// Optional presenter acceptance test. Pass the local demo code in CASE_PRESENTER_CODE.
const assert=require("node:assert/strict");
const {resolve}=require("node:path");
const {pathToFileURL}=require("node:url");
const {chromium}=require("playwright");

async function main(){
  assert.ok(process.env.CASE_PRESENTER_CODE,"Set CASE_PRESENTER_CODE for the locked presenter tour.");
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || process.env.CASE_BROWSER || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",msg=>{if(msg.type()==="error") errors.push(msg.text());});
    page.on("dialog",d=>d.accept(d.type()==="prompt" ? process.env.CASE_PRESENTER_CODE : undefined));
    page.setDefaultTimeout(10000);
    await page.goto(pathToFileURL(resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href);
    const ui=selector=>page.locator(selector);
    const click=selector=>ui(selector).click();
    if(await ui("#btnWelcomeClose").isVisible()) await click("#btnWelcomeClose");
    const run=async()=>{
      const before=await page.evaluate(()=>state.lastMeta?.runId);
      await click("#btnRun");
      await page.waitForFunction(id=>state.lastMeta?.runId && state.lastMeta.runId!==id,before,{timeout:30000});
      return page.evaluate(()=>({id:state.lastMeta.runId,corr:state.lastMeta.layers.corr,history:state.runHistory.length}));
    };
    const next=async step=>{
      await click("#tourNext");
      assert.equal(Number((await ui("#tourStep").textContent()).split("/")[0]),step,await ui("#tourTitle").textContent());
    };
    // Fill the normal rolling history through completed estimates on a fresh profile.
    await click("#deskBasis");
    await ui("#inIterations").fill("200");
    await ui("#inIterations").press("Tab");
    for(let i=0;i<6;i++) assert.equal((await run()).history,i+1);
    await click("#deskScenario");
    await click("#btnExampleLoadLcc");
    await click("#btnExampleClose");
    await click("#btnTour");
    await click("#btnTourPresenterLocked");
    await ui("#tourTitle").waitFor();
    assert.match(await ui("#tourTitle").textContent(),/Load built/i);
    const baseline=await ui("#scenarioSelect option").evaluateAll(options=>options.find(o=>/RAVENSHIELD.*Baseline/i.test(o.text))?.value);
    assert.ok(baseline);
    await ui("#scenarioSelect").selectOption(baseline);
    await click("#btnScenarioLoad");
    await next(2);
    assert.equal((await run()).history,6);
    await next(3);
    for(const value of ["5000000","5,000,000","$5,000,000","5M"]){
      await ui("#inBudget").fill("5,,000");
      await ui("#tourNext:disabled").waitFor();
      assert.match(await ui("#budgetStatus").textContent(),/invalid|enter|format/i);
      await ui("#inBudget").fill(value);
      await ui("#tourNext:enabled").waitFor();
    }
    await next(4);
    await ui("#chkLayerCostUnc").check();
    await ui("#chkLayerCorr").uncheck();
    await next(5);
    const a=await run();
    assert.equal(a.corr,false);
    await next(6);
    await ui("#chkLayerCorr").check();
    await next(7);
    const b=await run();
    assert.equal(b.corr,true);
    assert.notEqual(a.id,b.id);
    await next(8);
    await ui("#compareTable").waitFor();
    const rows=await ui("#compareTable tbody tr").evaluateAll(rows=>rows.map(r=>r.dataset.runId));
    assert.equal(rows.length,6);
    assert.deepEqual(rows.slice(0,2),[b.id,a.id]);
    await click("#tourEnd");
    await ui("#tourCard").waitFor({state:"hidden"});
    assert.deepEqual(errors,[]);
    console.log("PASS presenter launcher through visible comparison · six-entry history · four budget formats · matched off/on IDs",browser.version());
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
