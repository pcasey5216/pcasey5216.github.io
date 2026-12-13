// Exercise the same inputs, run gate and error links used by an analyst.
const assert=require("node:assert/strict");
const {resolve}=require("node:path");
const {pathToFileURL}=require("node:url");
const {chromium}=require("playwright");
const entry=process.env.CASE_TEST_URL || pathToFileURL(resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;
const fixture={
  settings:{baseYearFY:2027,outputBasis:"TY",iterations:200,seed:471,sampling:"MC",rho:0},
  lines:[
    {id:"assembly",name:"Assembly",baseCost:0,baseExpr:"RATE",baseMode:"FORMULA",wbs:"1.3",dist:"DET",appn:"3400",start:"2027-10-01",end:"2027-10-01"},
    {id:"fee",name:"Permit",baseCost:40,wbs:"",dist:"DET",appn:"3400",start:"2027-09-30",end:"2027-09-30"}
  ],
  vars:[{name:"RATE",unit:"RATE",basis:"BY",type:"SCALAR",dist:"DET",byFY:2026,value:80}],
  inflationTables:{"3400":{levels:{FY2027:100}}}
};

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||process.env.CASE_BROWSER,channel:process.env.CHROME_PATH||process.env.CASE_BROWSER?undefined:"chrome"});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",offline:entry.startsWith("file:")});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(10000);
    await p.goto(entry);
    if(await p.locator("#btnWelcomeClose").isVisible()) await p.locator("#btnWelcomeClose").click();
    const open=async model=>{
      await p.locator("#packFile").setInputFiles({name:"fixture.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(model))});
      await p.locator("#importMode").selectOption("REPLACE");
      await p.locator("#btnImportApply").click();
      await p.locator("#btnImportApply").waitFor({state:"hidden"});
    };
    const check=()=>p.locator("#tab-checks").click();
    const finding=(level,pattern)=>p.locator('#desk-checks [data-level="'+level+'"] li').filter({hasText:pattern});
    const verifyBadge=async()=>{
      const n=await p.locator("#desk-checks [data-level=warn] li").count();
      const errors=await p.locator("#desk-checks [data-level=error] li").count();
      const expected=[errors && errors+" error"+(errors===1?"":"s"),n && n+" warning"+(n===1?"":"s")].filter(Boolean).join(" · ");
      assert.equal(await p.locator("#workspaceHealth").textContent(),expected || "Model checks passed");
    };
    const follow=async(level,pattern)=>finding(level,pattern).getByRole("button").first().click();
    const run=async expected=>{
      const id=await p.evaluate(()=>state.lastMeta?.runId);
      await p.locator("#btnRun").click();
      await p.waitForFunction(prior=>diag.lastRunOk!==null && (diag.lastRunOk===false || state.lastMeta?.runId!==prior),id);
      assert.equal(await p.evaluate(()=>diag.lastRunOk),expected,await p.locator("#statusText").textContent());
      if(!expected) assert.equal(await p.evaluate(()=>state.lastMeta?.runId),id,"Failure must preserve the previous result");
      await check();
    };
    const initial=await p.locator("#workspaceHealth").textContent();
    await check();
    await verifyBadge();
    assert.equal(await p.locator("#workspaceHealth").textContent(),initial,"Badge and active check count should agree before navigation");
    await p.locator("#tab-inputs").click();
    await open(fixture);
    await check();
    assert.equal(await finding("warn",/missing index/).count(),2);
    assert.equal(await finding("warn",/WBS is blank/).count(),1);
    await verifyBadge();
    await run(true);
    // With only FY2027 on file, both conversion and escalation ratios are 1.
    assert.equal(await p.evaluate(()=>state.lastSummary.mean),120);
    await follow("warn",/FY2026 missing index/);
    const level=year=>p.locator('#inflationTablesWrap [data-appn="3400"][data-fy="FY'+year+'"]');
    await p.waitForFunction(()=>document.activeElement.dataset.fy==="FY2026");
    await level(2026).pressSequentially("80");
    await level(2028).pressSequentially("110");
    assert.equal(await level(2028).inputValue(),"110");
    await check();
    assert.equal(await finding("warn",/missing index/).count(),0);
    assert.equal(await finding("warn",/Inputs changed/).count(),1);
    await run(true);
    // $80 × 100/80 × 110/100, plus the $40 permit at index 100.
    assert.equal(await p.evaluate(()=>state.lastSummary.mean),150);
    assert.equal(await p.locator("#desk-checks .check-reconciliation .check-pass").count(),8);
    assert.match(await p.locator("#desk-checks dl").innerText(),/471/);
    assert.equal(await finding("warn",/Too few checkpoints/).count(),1);

    await p.locator("#tab-inputs").click();
    await p.locator('#desk-inputs [data-drawer="inflationCard"]').click();
    await level(2027).fill("0");
    await run(false);
    await follow("error",/FY2027 requires a positive/);
    await p.waitForFunction(()=>document.activeElement.dataset.fy==="FY2027");
    await level(2027).fill("100");
    await check();
    await follow("warn",/WBS is blank/);
    const cost=p.locator('#linesTbody tr[data-id="fee"] [data-k="baseCost"]');
    for(const value of ["","-5"]){
      await cost.fill(value);
      await run(false);
      await verifyBadge();
      await follow("error",/base cost/i);
      await p.waitForFunction(()=>document.activeElement.dataset.k==="baseCost");
      assert.equal(await cost.inputValue(),value);
    }
    await cost.fill("0");
    await p.locator('#desk-inputs [data-drawer="settingsDesk"]').click();
    await p.locator("#inRho").fill("-1");
    await p.locator("#inRho").press("Tab");
    await run(false);
    await follow("error",/Global correlation/);
    assert.equal(await p.locator("#inRho").inputValue(),"-1","Don't clamp invalid coefficients on failure");
    await p.locator("#inRho").fill("0");
    await p.locator("#inRho").press("Tab");
    await run(true);
    assert.ok(Math.abs(await p.evaluate(()=>state.lastSummary.mean)-110)<1e-8);
    await p.locator("#check-engine").click();
    await p.waitForFunction(()=>!diagnosticInProgress && diag.lastSelfTest!=null,null,{timeout:120000});
    assert.equal(await p.evaluate(()=>diag.lastSelfTest.pass),true,await p.locator("#selfTestOut").textContent());
    assert.match(await p.locator("#desk-checks [role=status]").textContent(),/Passed/);
    await p.setViewportSize({width:360,height:780});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.setViewportSize({width:1440,height:900});
    const scheduled=structuredClone(fixture);
    scheduled.settings.layers={costUnc:true,scheduleUnc:true,riskReg:true};
    scheduled.settings.scheduleCase={slipYears:1,probability:1,extraYears:0};
    scheduled.lines[0].scheduleEffect="SHIFT";
    scheduled.settings.riskEvents=[{id:"evt",name:"Supplier delay",activeCase:"untreated",untreated:{probability:0.3,low:40,high:90},mitigated:{probability:0,low:0,high:0},
      allocations:[{id:"allocation",fy:2031,wbs:"1.3",appn:"9999",percent:100}]}];
    await open(scheduled); await check();
    assert.equal(await finding("warn",/FY2029 missing/).count(),1);
    assert.equal(await finding("warn",/9999 · FY2031 missing/).count(),1);
    await follow("warn",/double count/);
    await p.waitForFunction(()=>document.activeElement.dataset.riskField==="overlap");
    const invalid=structuredClone(fixture);
    invalid.lines[0].start="2027-02-29";
    invalid.lines[1].end="2027-09-29";
    await open(invalid); await run(false);
    assert.equal(await finding("error",/start date invalid/).count(),1);
    assert.equal(await finding("error",/end date is before/).count(),1);
    await follow("error",/end date is before/);
    await p.waitForFunction(()=>document.activeElement.dataset.k==="end");
    assert.deepEqual(errors,[]);
    console.log("PASS diagnostics",browser.version(),"field links, BY conversion, TY escalation, stale evidence, invalid costs/dates/correlation, schedule/risk, reconciliation and self-test");
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
