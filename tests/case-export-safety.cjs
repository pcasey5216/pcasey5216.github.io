// Use only fictional markers. Test the actual downloaded files, including the
// full report's embedded editable model, and replay the stripped package.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const {chromium}=require("playwright");
const url=process.env.CASE_URL||pathToFileURL(path.resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;
const data={
  settings:{iterations:200,seed:117,baseYearFY:2027,outputBasis:"TY",sampling:"LHS",
    layers:{costUnc:false,varUnc:false,corr:false,riskReg:true,scheduleUnc:true},
    corrRationale:"NOTE-CORR",scheduleCase:{probability:1,slipYears:1,extraYears:0,rationale:"NOTE-SCHEDULE"},
    riskEvents:[{id:"event-id",name:"Fictional rework",activeCase:"untreated",
      untreated:{probability:1,low:5,high:5,extra:{note:"NOTE-NESTED"}},
      mitigated:{probability:0,low:0,high:0},mitigation:"NOTE-MITIGATION",overlap:"NOTE-OVERLAP",
      allocations:[{id:"allocation-id",wbs:"1.1",appn:"3400",fy:2027,percent:100,notes:"NOTE-ALLOC"}]}]},
  lines:[{id:"line-id",name:"Fictional product",wbs:"1.1",appn:"3400",baseCost:0,baseMode:"FORMULA",
    baseExpr:"QTY * RATE",fyDriver:"QTY",scheduleEffect:"SHIFT",dist:"DET",start:"2026-10-01",end:"2027-09-30",
    boe:{source:"NOTE-SOURCE",assumptions:"NOTE-ASSUME",reviewNotes:"NOTE-REVIEW",buildUp:{units:"NOTE-UNITS"}},
    attachments:{reviewNotes:"NOTE-CUSTOM"}}],
  vars:[{id:"qty",name:"QTY",type:"FY_SERIES",unit:"COUNT",series:{FY2027:2},notes:"NOTE-COUNT",dist:"DET"},
        {id:"rate",name:"RATE",type:"SCALAR",unit:"RATE",basis:"BY",value:50,dist:"DET",notes:"NOTE-RATE"}],
  inflationTables:{"3400":{label:"Fictional index",levels:{FY2027:1,FY2028:1.1},notes:"NOTE-INDEX"}}
};
async function load(page,fixture){
  const [chooser]=await Promise.all([page.waitForEvent("filechooser"),page.click("#btnImport")]);
  await chooser.setFiles({name:"fixture.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(fixture))});
  await page.selectOption("#importMode","REPLACE");
  await page.click("#btnImportApply");
  await page.locator("#btnImportApply").waitFor({state:"hidden"});
}
async function run(page){
  await page.click("#btnRun");
  await page.waitForFunction(()=>diag.lastRunOk===true);
  return page.evaluate(()=>({mean:state.lastSummary.mean,pe:state.lastSummary.pe,fy:state.lastFy.mean}));
}
async function download(page,button){
  const [d]=await Promise.all([page.waitForEvent("download"),page.click(button)]);
  return fs.readFile(await d.path(),"utf8");
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || process.env.CASE_BROWSER || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
  const errors=[];
  const open=async()=>{
    const p=await browser.newPage({offline:url.startsWith("file:"),reducedMotion:"reduce"});
    p.setDefaultTimeout(10000);
    p.on("pageerror",e=>errors.push(e.message));
    await p.goto(url);
    return p;
  };
  try{
    const p=await open();
    await load(p,data);
    const before=await run(p);
    // $100 in FY2027 moves to FY2028 at 1.10, plus $5 risk in FY2027.
    assert.ok(Math.abs(before.mean-115)<1e-8);
    await p.fill("#inBudget","125");
    await p.locator("#inBudget").press("Tab");
    assert.match(await p.innerText("#btnExport"),/Inputs \+ notes/);
    assert.match(await download(p,"#btnExport"),/NOTE-REVIEW/);
    const full=await download(p,"#decisionDownload");
    const companion=JSON.parse(decodeURIComponent(full.match(/href="data:application\/json;charset=utf-8,([^"]+)"/)[1]));
    assert.equal(companion.scenario.lines[0].boe.reviewNotes,"NOTE-REVIEW");
    const summary=await download(p,"#decisionSummaryDownload");
    assert.doesNotMatch(summary,/NOTE-|Fictional|QTY|RATE|line-id|event-id|href=|<script|<svg|<iframe|application\/json/);
    assert.match(summary,/Then-year USD.*FY2027/);
    assert.match(summary,/200 trials/);
    assert.match(summary,/\$115\.00/);
    assert.match(summary,/100\.0000% \(200 of 200\)/);
    const untrusted=await p.evaluate(()=>[state.lastMeta.runId,state.lastMeta.modelFingerprint]);
    for(const id of untrusted)assert.ok(!summary.includes(id));
    await p.click("#deskScenario");
    await p.click("#btnPackExport");
    await p.fill("#pkgNotes","NOTE-PACK");
    const backup=JSON.parse(await download(p,"#btnPkgExportDownload"));
    assert.equal(backup.notes,"NOTE-PACK");
    assert.equal(backup.scenario.vars[1].notes,"NOTE-RATE");
    assert.equal(backup.scenario.settings.riskEvents[0].untreated.extra.note,"NOTE-NESTED");
    assert.equal(backup.schemaVersion,2);
    assert.match(await p.innerText("#pkgExportBackdrop"),/schema v2/);
    await p.uncheck("#pkgIncNotes");
    assert.equal(await p.isDisabled("#pkgNotes"),true);
    const stripped=await download(p,"#btnPkgExportDownload");
    assert.doesNotMatch(stripped,/NOTE-|reviewNotes|assumptions|mitigation|rationale|provenance|boe/);
    assert.equal(stripped,await p.inputValue("#pkgJson"));
    assert.equal(JSON.parse(stripped).includes.notes,false);
    assert.equal(JSON.parse(stripped).scenario.lines[0].baseExpr,"QTY * RATE");
    await p.check("#pkgIncNotes");
    assert.equal(JSON.parse(await p.inputValue("#pkgJson")).scenario.lines[0].boe.reviewNotes,"NOTE-REVIEW");
    for(const width of [390,320]){
      await p.setViewportSize({width,height:760});
      assert.equal(await p.locator("#pkgExportBackdrop .modalBody").evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      const bounds=await p.locator("#btnPkgExportDownload").boundingBox();
      assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width&&bounds.y+bounds.height<=760);
    }
    await p.click("#btnPkgExportClose");
    await p.click("#btnAddRow");
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.click("#tab-charts");
    assert.equal(await download(p,"#decisionSummaryDownload"),summary,"later working edits must not change prior results");
    const replay=await open();
    await load(replay,JSON.parse(stripped));
    assert.deepEqual(await run(replay),before);
    assert.deepEqual(errors,[]);
    console.log("PASS complete backup, no-notes package and replay, full CSV and model disclosure, isolated summary only, phone export controls",browser.version());
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
