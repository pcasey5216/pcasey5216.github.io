// Browser regression checks for Help, the glossary and every public tour.
// Set CASE_PRESENTER_CODE locally to include all presenter checkpoints.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const path=require("node:path"),{pathToFileURL}=require("node:url"),fs=require("node:fs");
const url=process.env.CASE_URL||pathToFileURL(path.resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;
const axe=fs.readFileSync(require.resolve("axe-core/axe.min.js"),"utf8");
const shots=process.env.CASE_GUIDE_SHOTS;
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || process.env.CASE_BROWSER || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
 const errors=[], issues=[];
 let total=0,sections=0,scans=0;
 try{
 const p=await browser.newPage({viewport:{width:1360,height:900},reducedMotion:"reduce",offline:true});
 p.setDefaultTimeout(6500);
 p.on("pageerror",e=>errors.push(e.message));
 p.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 let presenter=false;
 p.on("dialog",d=>d.type()==="prompt" && !presenter?d.dismiss():d.accept(d.type()==="prompt"?process.env.CASE_PRESENTER_CODE:undefined));
 await p.addInitScript(()=>{
   // Do not overwrite a user's clipboard during automated tests.
   Object.defineProperty(navigator,"clipboard",{value:{writeText:async data=>{window.copied=data;}}});
 });
 const visit=async()=>{await p.goto(url);await p.waitForSelector("#desk");};
 const l=s=>p.locator(s),click=async s=>l(s).click();
 const snap=async name=>{if(shots){await p.screenshot({path:path.join(shots,name+".png")});}};
 const scan=async name=>{
   if(!await p.evaluate(()=>!!window.axe))await p.evaluate(axe);
   const result=await p.evaluate(async()=>(await axe.run(document,{
    runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]},resultTypes:["violations"]
   })).violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]));
   if(result.length){console.log(name,JSON.stringify(result).slice(0,900));issues.push([name,result]);}
   scans++;
 };
 await visit();
 const press=key=>p.keyboard.press(key);
 const tabs=await p.locator("#helpToc [data-help-nav]").evaluateAll(arr=>arr.map(e=>e.dataset.helpNav));
 assert.equal(tabs.length,24);
 const broken=await p.evaluate(()=>[...document.querySelectorAll("[data-help-nav],[data-help],[data-math-link]")].map(e=>e.dataset.helpNav||e.dataset.help||e.dataset.mathLink).filter(id=>id&&!document.getElementById(id)));
 assert.deepEqual([...new Set(broken)],[]);
 const button=key=>'#helpToc [data-help-nav="'+key+'"]';
 if(!process.env.CASE_TOURS_ONLY && !process.env.CASE_REVIEW_ONLY){
   // Check deep links on first use, before the main Help button can wire anything.
   await click("#deskBasis");
   for(const id of ["math-sampling","math-correlation","math-inflation","math-convergence"]){
     const trigger=l('#settingsRow [data-math-link="'+id+'"]').first();
     await trigger.press("Enter");
     await p.waitForFunction(id=>document.querySelector(".mathNavItem.active")?.dataset.mathNav===id,id);
     assert(await l("#help-mathref").isVisible());
     await press("Escape");await l("#helpBackdrop").waitFor({state:"hidden"});
   }
   await l('[data-tip="seed"]').first().click({modifiers:["Control"]});
   await p.waitForFunction(()=>document.querySelector(".glossDetailTitle")?.textContent==="Random Seed");
   assert(await l("#help-glossary").isVisible());
   await press("Escape");await l("#helpBackdrop").waitFor({state:"hidden"});
   await click("#deskBasis");
 }
 if(!process.env.CASE_TOURS_ONLY && !process.env.CASE_REVIEW_ONLY)for(const [width,theme] of [[1360,"light"],[390,"dark"],[320,"light"]]){
   await p.setViewportSize({width,height:844});
   await l("#appearance").selectOption(theme);
   await click("#btnHelp");await p.waitForFunction(()=>document.activeElement.id==="helpSearch");
   await snap("help-"+width);
   if(width<720){
    await click("#btnHelpTocToggle");await p.waitForSelector("#helpToc.open");await press("Escape");
    assert.equal(await l("#btnHelpTocToggle").getAttribute("aria-expanded"),"false");assert(await l("#helpSearch").isVisible());
   }
   const topic=async id=>{
     if(width<=720)await click("#btnHelpTocToggle");
     await click(button(id));await l("#"+id).waitFor();
     assert.equal(await l(".helpSection:visible").count(),1,id);
     assert.equal(await l(button(id)).getAttribute("aria-current"),"page",id);
     const overflow=await p.evaluate(()=>Array.from(document.querySelectorAll("#helpBackdrop,.helpGrid,.helpTopRow,.helpContent,.helpSection:not([hidden]),.mathRefBody,.glossaryShell")).filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth-el.clientWidth]));
     assert.deepEqual(overflow,[],id+" at "+width);
   };
   for(const id of tabs){
    await topic(id);sections++;
    if(["help-quickstart","help-mathref","help-glossary","help-risk"].includes(id))await scan(width+" "+theme+" "+id);
    if(id==="help-mathref"){
      const anchors=await l("#mathRefNav button").evaluateAll(nodes=>nodes.map(n=>n.dataset.mathNav));
      for(const a of anchors){await click('[data-math-nav="'+a+'"]');await l("#"+a).waitFor();}
      await l("#mathRefSearch").fill("Gaussian");assert(await l("#math-correlation").isVisible());
      await click('[data-copy-math="math-correlation"]');
      assert.match(await p.evaluate(()=>window.copied),/Gaussian copula/i);
      await click("#btnMathCopyAll");
      assert.match(await p.evaluate(()=>window.copied),/one-based rank/);
      await l("#mathRefSearch").fill("");await snap("methods-"+width);
    }
    if(id==="help-glossary"){
      await l("#glossarySearchMini").fill("doesnotexist");
      assert.match(await l("#glossaryList").innerText(),/No matches/);
      await l("#glossarySearchMini").fill("P80");await click('[data-key="p80"]');
      assert.equal(await l(".glossDetailTitle").innerText(),"P80");
      await l("#glossarySearchMini").fill("");await click('#glossaryAZ [data-letter="A"]');await click('#glossaryAZ [data-letter="All"]');
      if(width===1360){
       const keys=await l("#glossaryList button").evaluateAll(nodes=>nodes.map(n=>n.dataset.key));
       for(const key of keys){
         await click('#glossaryList [data-key="'+key+'"]');
         assert.equal(await l("#glossaryList [aria-pressed=true]").getAttribute("data-key"),key);
         assert((await l("#glossaryDetail").innerText()).trim().length>10);
       }
       console.log("Read all",keys.length,"glossary entries");
      }
    }
    if(id==="help-risk")await snap("risk-guide-"+width);
   }
   await click("#btnHelpWhatsNew");await l("#help-whatsnew").waitFor();
   await l("#helpSearch").fill("abcdefghijnonexistent");assert.match(await l("#helpMatches").innerText(),/No topics found/);
   await l("#helpSearch").fill("coverage floor");await click("#helpMatches button:has-text('Glossary')");await l("#help-glossary").waitFor();
   await l("#helpSearch").fill("conditional cost");await click("#helpMatches button:has-text('Discrete risk')");await l("#help-risk").waitFor();
   await topic("help-quickstart");
   await click(width===320?"#btnHelpStartGuided":"#btnHelpStartQuick");await l("#tourCard").waitFor();assert(!await l("#helpBackdrop").isVisible());
   await press("Escape");await l("#tourCard").waitFor({state:"hidden"});assert.equal(await p.evaluate(()=>document.activeElement.id),"btnTour");
   console.log("Passed Help",width,theme);
 }
 if(!process.env.CASE_HELP_ONLY && !process.env.CASE_REVIEW_ONLY){
 for(const width of process.env.CASE_GUIDE_DESKTOP?[1360]:[1360,390]){
   await p.setViewportSize({width,height:844});
   await l("#appearance").selectOption(width===390?"dark":"light");
   await l("#btnTour").focus();await press("ArrowDown");assert.equal(await p.evaluate(()=>document.activeElement.id),"btnTourGuided");
   await press("End");assert.equal(await p.evaluate(()=>document.activeElement.id),"btnTourReview");
   await press("Escape");await l("#tourMenu .menuPanel").waitFor({state:"hidden"});
   await click("#btnTour");await click("#btnTourPresenterLocked");assert(!await l("#tourCard").isVisible());
   const launchers=await l("#tourMenu button").evaluateAll(nodes=>nodes.map(el=>el.id));
   await click("#deskBasis");await l("#inIterations").fill("200");await l("#inIterations").press("Tab");await click("#deskBasis");
   const estimate=async()=>{
     const id=await p.evaluate(()=>state.lastMeta?.runId);
     await click("#btnRun");
     await p.waitForFunction(id=>state.lastMeta?.runId && state.lastMeta.runId!==id,id,{timeout:45000});
   };
   for(const id of launchers){
     presenter=id==="btnTourPresenterLocked";
     if(presenter && !process.env.CASE_PRESENTER_CODE)continue;
     if(presenter){
       await click("#deskScenario");
       if(!await l("#btnExampleLoadLcc").isVisible())await click("#deskScenario");
       await click("#btnExampleLoadLcc");await click("#btnExampleClose");
     }
     if(process.env.CASE_GUIDE_ONE && id!==process.env.CASE_GUIDE_ONE)continue;
     await click("#btnTour");if(id==="btnTourGuided")await snap("tours-"+width);await click("#"+id);
     await l("#tourCard").waitFor();
     const count=await p.evaluate(()=>tour.steps.length);
     for(let i=1;i<=count;i++){
       await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
       const state=await p.evaluate(()=>{
        const rect=document.querySelector("#tourCard").getBoundingClientRect();
        const target=tour._focusEl;
        return {idx:tour.idx+1,active:tour.active,el:tour.steps[tour.idx].el,title:document.querySelector("#tourTitle").innerText,visible:!!target?.getClientRects().length,box:[rect.left,rect.top,rect.right,rect.bottom],needsGate:!!tour.steps[tour.idx].waitForState,button:!!document.querySelector("#tourNext").disabled};
       });
       const label=width+" "+id+" step "+i+" of "+count+" "+JSON.stringify(state);
       assert.equal(state.idx,i,label);assert(state.active && state.visible,label);
       assert(state.box[0]>=-1 && state.box[1]>=-1 && state.box[2]<=width+1 && state.box[3]<=845,label);
       if(i===1 && id==="btnTourQuick"){
        await snap("quick-tour-"+width);
        await press("F6");assert.equal(await p.evaluate(()=>document.activeElement.id),"deskScenario");
        await press("F6");assert.equal(await p.evaluate(()=>document.activeElement.id),"tourTitle");
        await scan("Tour "+width);
       }
       if(i===2 && id==="btnTourGuided"){await click("#tourBack");assert.equal(await p.evaluate(()=>tour.idx),0);await click("#tourNext");}
       if(state.needsGate){
         if(state.el==="#btnRun")await estimate();
         else if(state.el==="#layersWrap"){await l("#chkLayerCostUnc").check();await l("#chkLayerCorr").uncheck();}
         else if(state.el==="#chkLayerCorr"){await l("#chkLayerCorr").check();}
         else if(state.el==="#inBudget"){await l("#inBudget").fill("200M");}
         else if(state.el==="#btnCopySummary")await click("#btnCopySummary");
         else if(state.el==="#scenarioSelect"){
            const selected=await l("#scenarioSelect option").evaluateAll(opts=>opts.find(o=>/RAVENSHIELD.*Baseline/i.test(o.text))?.value);
            assert(selected);await l("#scenarioSelect").selectOption(selected);await click("#btnScenarioLoad");
         }else assert.fail(label);
         await p.waitForSelector("#tourNext:enabled");
       }
       if(presenter && i>=11 && i<=13){
         const [open,close]=[["#linesTbody button[data-act=fxedit]","#btnFxClose"],["#linesTbody button[data-act=phaseEdit]:enabled","#btnPhClose"],["#btnCorrDetails","#btnCorrClose"]][i-11];
         await l(open).first().click();
         if(i===13)assert.match(await l("#corrSummaryBox").innerText(),/0\.99/);
         await click(close);await l("#tourCard").waitFor();
       }
       if(i<count)await click("#tourNext");else await click("#tourEnd");total++;
     }
     await l("#tourCard").waitFor({state:"hidden"});assert.equal(await p.evaluate(()=>document.activeElement.id),"btnTour");
     console.log("Passed",width,id,count);
   }
 }
 }
 if(process.env.CASE_REVIEW_ONLY || (!process.env.CASE_TOURS_ONLY && !process.env.CASE_HELP_ONLY)){
   await p.setViewportSize({width:1360,height:900});
   const review=async()=>{
     if(!await l("#btnExampleLoadLcc").isVisible())await click("#deskScenario");
     await click("#btnExampleLoadLcc");await click("#btnExampleReviewOpen");
   };
   const destinations=["inIterations","chkLayerCostUnc","btnRun","cdf","fy-mode","rank","btnReviewPackExport"];
   for(const [i,id] of destinations.entries()){
     await review();
     await l(".reviewJump").nth(i).click();
     await p.waitForFunction(id=>(document.activeElement.id||document.activeElement.dataset.plot)===id,id);
     assert.equal(await l("#exampleBackdrop:visible,#reviewBackdrop:visible").count(),0);
     if(id==="cdf"||id==="rank")assert.equal(await l('#plotKind [data-plot="'+id+'"]').getAttribute("aria-pressed"),"true");
   }
   await review();await click("#btnReviewStartTour");
   await p.waitForFunction(()=>document.activeElement.id==="tourTitle");
   await click("#tourEnd");await review();
   const [download]=await Promise.all([p.waitForEvent("download"),click("#btnReviewExportPack")]);
   assert.equal(JSON.parse(fs.readFileSync(await download.path(),"utf8")).scenarios.length,3);
   console.log("Passed seven reviewer jumps, keyboard focus, tour and three-scenario example export");
 }
 assert.deepEqual(errors,[]);assert.deepEqual(issues,[]);
 console.log("PASS",browser.version(),"Help views",sections,"tour steps",total,"axe checks",scans);
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});
