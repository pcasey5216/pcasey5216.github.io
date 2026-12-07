// Offline integration check for direct FY formulas, schedule changes, risk events and run ownership.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const model = {
  settings: { baseYearFY:2026, outputBasis:'TY', seed:117, iterations:1000, sampling:'LHS',
    layers:{costUnc:false, varUnc:false, corr:false, riskReg:true, scheduleUnc:true},
    scheduleCase:{probability:1, slipYears:1, extraYears:1, rationale:'Shared supplier slip'},
    riskEvents:[{id:'shared',name:'Rework',activeCase:'untreated',untreated:{probability:1, low:100, high:100},
      mitigated:{probability:0,low:0, high:0}, mitigation:'Inspect',overlap:'Additional parts only',
      allocations:[{id:'part1',fy:2026,percent:60,wbs:'1.1',appn:'3400'},{id:'part2',fy:2030,percent:40,wbs:'2.1',appn:'9999'}]}]},
  lines:[
    {id:'labor',name:'Crew',wbs:'1.1',appn:'3400',baseMode:'FORMULA',baseExpr:'QTY * RATE',fyDriver:'QTY',
      dist:'DET',baseCost:0,scheduleEffect:'LABOR',extensionAnnualBY:10,start:'2025-10-01',end:'2026-09-30'},
    {id:'risk/shared/part1',name:'ID collision control',wbs:'9',appn:'3400',baseMode:'NUMBER',baseCost:0,dist:'DET',
      start:'2025-10-01',end:'2026-09-30'}
  ],
  vars:[
    {id:'qty',name:'QTY',type:'FY_SERIES',unit:'COUNT',dist:'DET',series:{FY2026:2,FY2027:3}},
    {id:'rate',name:'RATE',type:'SCALAR',unit:'RATE',basis:'BY',byFY:null,value:10,dist:'DET'}
  ],
  inflationTables:{
    '3400':{label:'Crew',levels:{FY2026:1,FY2027:1.2,FY2028:1.5,FY2029:1.6,FY2030:1.8}},
    '9999':{label:'Risk-only index',levels:{FY2026:1,FY2027:1.2,FY2028:1.5,FY2029:1.7,FY2030:2}}
  },wbsTemplateId:''
};
const click=(page,sel)=>page.locator(sel).evaluate(el=>el.click());
async function open(page, data){
  await page.locator('#packFile').setInputFiles({name:'cross-case.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await page.locator('#btnImportApply').waitFor({state:'visible'});
  await click(page,'#btnImportApply');
  await page.locator('#btnImportApply').waitFor({state:'hidden'});
}
async function run(page){
  await click(page,'#btnRun');
  await page.waitForFunction(()=>diag.lastRunOk!==null);
  const r=await page.evaluate(()=>({ok:diag.lastRunOk,status:document.querySelector('#statusBox').innerText,
    summary:state.lastSummary,meta:state.lastMeta,lines:state.lastLines,fy:state.lastFy,wbs:state.lastWbs,
    totals:Array.from(lastResultsFull?.totals || [])}));
  assert.ok(r.ok,r.status); return r;
}
async function download(page,sel){
  const [d]=await Promise.all([page.waitForEvent('download'),click(page,sel)]);
  return fs.readFile(await d.path(),'utf8');
}
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
  try{
    const url=process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href;
    const page=await b.newPage({offline:url.startsWith('file:')}); await page.goto(url); await open(page,model);
    const exact=await run(page);
    assert.equal(exact.meta.execution,'Web Worker');
    assert.equal(exact.summary.pe,196); // original-schedule TY wages 56 + expected fixed-year risk 140
    assert.equal(exact.summary.mean,225);
    assert.deepEqual(exact.fy.keys,['FY2026','FY2027','FY2028','FY2029','FY2030']);
    assert.deepEqual(exact.fy.mean,[60,24,45,16,80]);
    assert.deepEqual(exact.lines.map(x=>x.mean),[85,0,60,80]);
    assert.equal(new Set(exact.lines.map(x=>x.id)).size,4);
    assert.deepEqual(exact.wbs.byFy.mean.slice(0,5),exact.fy.mean);
    const costNode=exact.wbs.model.nodes.findIndex(x=>x.key==='1.1');
    assert.equal(exact.wbs.stats[costNode].p80,145);
    assert.deepEqual(exact.wbs.byFy.mean.slice(costNode*5,costNode*5+5),[60,24,45,16,0]);
    assert.equal(await page.locator('#inflationTablesWrap [data-appn="9999"][data-fy="FY2030"]').count(),1);
    assert.equal(exact.meta.inputs.lines.length,2); // risk report rows stay out of the editable model
    assert.equal(exact.meta.inputs.lines[0].fyDriver,'QTY');
    assert.equal(exact.meta.inputs.lines[0].scheduleEffect,'LABOR');
    assert.deepEqual(exact.meta.inputs.settings.riskEvents,model.settings.riskEvents);
    const csv=await download(page,'#btnExport');
    for(const term of ['RiskAllocations','FY2030','9999','ScheduleCaseProbability,1','Rework','QTY']) assert.ok(csv.includes(term),term);
    const decision=await download(page,'#decisionDownload');
    for(const term of ['<h2>Discrete events</h2>','Additional parts only','<h2>Schedule case</h2>','Shared supplier slip']){
      assert.ok(decision.includes(term),'Funding report should display '+term);
    }
    await click(page,'#btnPackExport');
    const pkg=JSON.parse(await download(page,'#btnPkgExportDownload'));
    pkg.scenario.settings.scheduleCase.probability=0.5;
    pkg.scenario.settings.riskEvents[0].untreated.probability=0.25;
    await open(page,pkg);
    const worker=await run(page);
    assert.deepEqual([...new Set(worker.totals)],[56,85,196,225]);
    const fallback=await b.newPage({offline:url.startsWith('file:')});
    await fallback.addInitScript(()=>{window.Worker=undefined;});
    await fallback.goto(url); await open(fallback,pkg);
    const replay=await run(fallback);
    assert.equal(replay.meta.execution,'Chunked fallback');
    assert.deepEqual(replay.totals,worker.totals);
    assert.deepEqual(replay.fy,worker.fy);
    assert.deepEqual(replay.wbs.stats,worker.wbs.stats);
    assert.deepEqual(replay.meta.riskOutcomes,worker.meta.riskOutcomes);
    console.log('PASS combined fiscal formula, schedule extension, fixed-year risk and worker/fallback replay',b.version(),exact.fy.mean);
  }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
