const assert=require("node:assert/strict");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const {chromium}=require("playwright");
const entry=process.env.CASE_URL||pathToFileURL(path.resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;
const approx=(actual,want,eps=1e-8)=>assert.ok(Math.abs(actual-want)<eps,actual+" vs "+want);
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CASE_BROWSER||process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try{
    const p=await b.newPage({viewport:{width:1440,height:900},offline:entry.startsWith("file:"),reducedMotion:"reduce"});
    p.setDefaultTimeout(12000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await p.goto(entry);await p.waitForSelector("#linesTbody tr");
    const row=i=>p.locator("#linesTbody tr").nth(i);
    const open=async(i=2)=>{
      await row(i).locator('[data-act="lineFit"]').press("Enter");
      await p.waitForSelector("#lineFit[open]");
    };
    const choose=async dist=>{await row(2).locator('[data-k="dist"]').selectOption(dist);await open();};
    const set=async(a,b)=>{
      await p.fill("#fitA",String(a));
      if(b!==undefined)await p.fill("#fitB",String(b));
    };
    const pair=async(i=2)=>p.evaluate(i=>[state.lines[i].lowPct,state.lines[i].highPct],i);
    const save=async()=>{
      await p.click("#fitSave");
      await p.waitForSelector("#lineFit[open]",{state:"detached"});
    };
    const blocked=async pattern=>{
      assert.ok(await p.isDisabled("#fitSave"));
      assert.match(await p.innerText("#fitError"),pattern);
    };
    // Formula base is evaluated with variable year conversions. Saving must leave the equation intact.
    const formula=await p.evaluate(()=>state.lines[0]);
    const base=await p.evaluate(()=>getLineBaseDeterministic(state.lines[0],buildLineVarLookup(state.lines[0])));
    await open(0);await set(.5*base,2*base);await save();
    assert.deepEqual(await pair(0),[-50,100]);
    assert.deepEqual(await p.evaluate(()=>state.lines[0]),{...formula,lowPct:-50,highPct:100});
    await p.click("#btnUndo");
    assert.deepEqual(await p.evaluate(()=>state.lines[0]),formula);
    const baseInput=row(2).locator('[data-k="baseCost"]');
    await baseInput.fill("100");await baseInput.press("Tab");
    for(const [dist,expected] of [["TRI","$110.00"],["PERT","$105.00"],["UNIF","$115.00"]]){
      await choose(dist);await set(101,150);await blocked(/minimum/);
      await set(80,99);await blocked(/maximum/);
      await set(80,150);
      assert.ok((await p.innerText("#fitPreview")).includes(expected));
      await save();assert.deepEqual(await pair(),[-20,50]);
    }
    await choose("NORM");await set(-1);await blocked(/greater/);
    await set(15);await p.selectOption("#fitMethod","cv");
    approx(+await p.inputValue("#fitA"),15);
    await set(25);await save();
    assert.deepEqual(await pair(),[-50,50]);
    await open();await set(60);await save();assert.deepEqual(await pair(),[-120,120]);
    assert.equal(await p.evaluate(()=>sampleCost(state.lines[2],.01)),0);
    await choose("LOGN_Q");await set(0,180);await blocked(/positive/);
    await set(100,99);await blocked(/P90/);
    await set(80,180);
    assert.match(await p.innerText("#fitPreview"),/\$120\.00/);
    await save();assert.deepEqual(await pair(),[-20,80]);
    const quantiles=await p.evaluate(()=>[.1,.5,.9].map(q=>sampleCost(state.lines[2],q)));
    [80,120,180].forEach((x,i)=>approx(quantiles[i],x,.0001));
    await p.click("#btnRun");await p.waitForFunction(()=>diag.lastRunOk);
    await p.click("#tab-inputs");
    await p.setViewportSize({width:320,height:640});await p.selectOption("#appearance","dark");
    await open();await p.selectOption("#fitMethod","moments");
    await set(125,-1);await blocked(/CV/);await set(125,75);
    assert.ok(await p.locator("#lineFit").evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().bottom<=innerHeight));
    await save();
    const fitted=await pair();
    // Independent mean / median identity. CV 75% gives a 1.25 ratio.
    approx(await p.evaluate(()=>sampleCost(state.lines[2],.5)),100);
    assert.match(await p.innerText("#runStamp"),/Edited since run/);
    await p.reload();await p.waitForSelector("#linesTbody tr");
    assert.deepEqual(await pair(),fitted);
    await baseInput.fill("200");await baseInput.press("Tab");
    approx(await p.evaluate(()=>sampleCost(state.lines[2],.5)),200);
    await open();await p.selectOption("#fitMethod","moments");
    approx(+await p.inputValue("#fitA"),250);approx(+await p.inputValue("#fitB"),75);
    await set(100,0);await p.keyboard.press("Escape");
    assert.deepEqual(await pair(),fitted);
    await open();await set(85,180);await p.click("#fitCancel");assert.deepEqual(await pair(),fitted);
    await choose("LOGN");assert.ok(await p.isHidden("#fitSave"));
    assert.match(await p.innerText("#fitAdvice"),/base as the median/);
    await p.click("#fitCancel");assert.deepEqual(await pair(),fitted);
    await baseInput.fill("0");await baseInput.press("Tab");await choose("TRI");
    await blocked(/positive/);
    assert.deepEqual(errors,[]);
    console.log("PASS line distribution fits, bounds, SD, CV, P10/P90, formula, undo, scaling, cancellation and reload",b.version());
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
