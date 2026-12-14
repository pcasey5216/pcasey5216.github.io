// Exercise the actual draggable WBS splitter and column controls in fresh browser profiles.
const assert=require("node:assert/strict");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const {chromium}=require("playwright");
const entry=process.env.CASE_URL||pathToFileURL(path.resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;
const browserPath=process.env.CASE_BROWSER||process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe";
(async()=>{
  const b=await chromium.launch({executablePath:browserPath});
  const problems=[];
  try{
    for(const touch of [false,true]){
      const size=width=>({width,height:touch?844:960});
      const p=await b.newPage({viewport:size(touch?390:1440),hasTouch:touch,offline:entry.startsWith("file:"),reducedMotion:"reduce"});
      p.setDefaultTimeout(10000);
      p.on("pageerror",e=>problems.push(e.message));
      p.on("console",m=>{if(m.type()==="error")problems.push(m.text());});
      const divider=p.locator("#wbsDivider"), name=p.locator('[data-column="name"].sizeGrip');
      const open=async()=>{
        await p.goto(entry);await divider.waitFor();
        await p.waitForFunction(()=>storageAccess.ready.then(()=>storageAccess.canWrite()));
      };
      const settle=async()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const width=async col=>p.locator("#linesTable th:nth-child("+col+")").evaluate(el=>el.offsetWidth);
      const tree=async()=>p.locator(touch?"#branchRows":"#structure").evaluate((el,t)=>t?el.offsetHeight:el.offsetWidth,touch);
      const check=async()=>{
        await settle();
        const {diff,overflow}=await p.evaluate(()=>{
          const head=[...document.querySelectorAll("#linesTable th")];
          const row=[...document.querySelectorAll("#linesTbody tr:not([hidden])").item(0).cells];
          return {diff:row.flatMap((c,i)=>c.offsetWidth===head[i].offsetWidth?[]:[i]),overflow:document.documentElement.scrollWidth-innerWidth};
        });
        assert.deepEqual(diff,[]);assert.equal(overflow,0);
      };
      const cdp=await p.context().newCDPSession(p);
      const drag=async(el,dx,dy,cancel=false)=>{
        await el.scrollIntoViewIfNeeded();
        const box=await el.boundingBox(), x=box.x+box.width/2,y=box.y+box.height/2;
        if(touch){
          const dispatch=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
          await dispatch("touchStart",[{x,y}]);
          await dispatch("touchMove",[{x:x+dx,y:y+dy}]);
          await dispatch(cancel?"touchCancel":"touchEnd",[]);
        }else{
          await p.mouse.move(x,y);
          await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:3});
          if(cancel)await p.keyboard.press("Escape");
          await p.mouse.up();
        }
        await settle();
      };
      await open();
      assert.equal(await divider.getAttribute("aria-orientation"),touch?"horizontal":"vertical");
      const initial=await tree();
      await drag(divider,touch?0:62,touch?62:0);
      assert.equal(await tree(),initial+62);
      const newTree=await tree();
      await drag(divider,touch?0:30,touch?30:0,true);
      assert.equal(await tree(),newTree);
      await divider.press(touch?"ArrowUp":"ArrowLeft");
      assert.equal(await tree(),newTree-8);
      await divider.press(touch?"ArrowDown":"ArrowRight");
      await p.fill("#deskSearch","Hardware");
      await p.waitForFunction(()=>document.querySelector("#deskCount").textContent==="1 / 3");
      await p.locator("#linesTbody tr:not([hidden]) .rowSelect").click();
      const before=await width(2);
      await drag(name,58,0);
      const after=await width(2);
      assert.equal(after,before+58);
      await name.press("Shift+ArrowLeft");assert.equal(await width(2),after-32);
      await name.press("Shift+ArrowRight");assert.equal(await width(2),after);
      await p.click('#tab-fiscal');await p.click('#tab-inputs');
      assert.equal(await width(2),after);
      assert.equal(await p.inputValue("#deskSearch"),"Hardware");
      assert.ok(await p.locator("#linesTbody tr:not([hidden]) .rowSelect").isChecked());
      for(const view of ["schedule","all","cost"]){
        await p.selectOption("#deskColumns",view);
        await check();assert.equal(await width(2),after);
      }
      await open();
      assert.equal(await tree(),newTree);
      assert.equal(await width(2),after);
      await p.click("#sheetLayout");await p.selectOption("#whichSize","name");
      await p.fill("#sizePixels","233");await p.press("#sizePixels","Enter");
      assert.equal(await width(2),233);
      await p.press("#sizePixels","Escape");
      assert.equal(await p.evaluate(()=>document.activeElement.id),"sheetLayout");
      if(touch){
        await p.setViewportSize(size(320));await check();
        await p.setViewportSize(size(390));
      }else{
        await p.click("#btnRun");await p.waitForFunction(()=>diag.lastRunOk);
        await p.click("#tab-inputs");
        const stamp=await p.locator("#runStamp").innerText();
        await name.dblclick(); assert.equal(await width(2),before);
        await divider.press("End");await check();
        await divider.press("Home");await check();
        await divider.press("Enter");assert.equal(await tree(),initial);
        assert.equal(await p.locator("#runStamp").innerText(),stamp);
        await p.setViewportSize(size(961));await check();
        await p.setViewportSize(size(960));await check();
        await p.setViewportSize(size(1440));
      }
      await p.click("#sheetLayout");await p.click("#sizeReset");await check();
      assert.equal(await tree(),initial);
      await open();assert.equal(await tree(),initial);
      console.log("PASS",touch?"touch":"desktop",b.version(),"drag, keyboard, cancellation, numeric sizing, responsive alignment, reload and reset");
      await p.close();
    }
    assert.deepEqual(problems,[]);
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
