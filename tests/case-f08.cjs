const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const url=process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href;
const click=(p,sel)=>p.locator(sel).evaluate(el=>el.click());
const set=(p,sel,v)=>p.locator(sel).evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));},String(v));
async function load(p,obj){
  await p.locator('#packFile').setInputFiles({name:'case.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
  await p.locator('#btnImportApply').waitFor({state:'visible'}); await click(p,'#btnImportApply');
}
async function run(p){
  const old=await p.evaluate(()=>state.lastMeta?.runId || null);
  await click(p,'#btnRun');
  await p.waitForFunction(id=>state.lastMeta?.runId && state.lastMeta.runId!==id,old);
  return p.evaluate(()=>({summary:state.lastSummary,fy:state.lastFy,wbs:state.lastWbs.byFy,lines:state.lastLines,totals:lastResultsFull.totals}));
}
async function download(p,id){
  const [d]=await Promise.all([p.waitForEvent('download'),click(p,id)]); return fs.readFile(await d.path(),'utf8');
}
const template={baseMode:'NUMBER',dist:'DET',start:'2025-10-01',end:'2026-09-30',appn:'3400'};
const model={settings:{iterations:200,seed:8137,sampling:'MC',baseYearFY:2026,outputBasis:'BY'},vars:[],
  inflationTables:{'3400':{label:'Reference',levels:{FY2026:1,FY2027:1.2,FY2028:1.5}}},
  lines:[{...template,id:'equipment',name:'Fixed equipment',wbs:'1.1',baseCost:100},{...template,id:'labor',name:'Crew labor',wbs:'1.2',baseCost:20}]};
async function main(){
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH,channel:process.env.CHROME_PATH?undefined:'chrome'});
 try{
  const p=await b.newPage();await p.goto(url);await load(p,model);
  assert.deepEqual((await run(p)).fy.mean,[120]);
  await click(p,'#chkLayerSchedUnc');
  await set(p,'[data-schedule-field="probability"]',100);
  await set(p,'[data-schedule-field="extraYears"]',1);
  await set(p,'[data-schedule-field="rationale"]','One FY rework and an extra crew year.');
  await set(p,'tr[data-id="equipment"] select[data-schedule-line]','SHIFT');
  await set(p,'tr[data-id="labor"] select[data-schedule-line]','LABOR');
  await set(p,'tr[data-id="labor"] input[data-schedule-line]',30);
  let r=await run(p);
  assert.deepEqual(r.fy.keys,['FY2026','FY2027','FY2028']);assert.deepEqual(r.fy.mean,[0,120,30]);
  assert.deepEqual(r.lines.map(l=>l.mean),[100,50]);assert.equal(r.summary.pe,120);
  assert.deepEqual(r.wbs.mean.slice(0,3),[0,120,30]);
  await set(p,'#inOutputBasis','TY');
  r=await run(p);assert.deepEqual(r.fy.mean,[0,144,45]);assert.equal(r.summary.mean,189);
  assert.equal(await p.locator('input[data-appn="3400"][data-fy="FY2028"]').count(),1);
  const csv=await download(p,'#btnExport');assert.match(csv,/ScheduleSlipFYs,1/);assert.match(csv,/One FY rework/);
  await click(p,'#btnPackExport');const pkg=JSON.parse(await download(p,'#btnPkgExportDownload'));
  const q=await b.newPage();await q.goto(url);await load(q,pkg);
  r=await run(q);assert.equal(r.summary.mean,189);
  await set(q,'[data-schedule-field="probability"]',50);
  const sampled=await run(q);
  assert.deepEqual([...new Set(sampled.totals)],[120,189]);
  assert.deepEqual((await run(q)).totals,sampled.totals);
  await set(q,'[data-schedule-field="probability"]',0);
  assert.deepEqual((await run(q)).fy.mean,[120]);
  await click(q,'#chkLayerSchedUnc');
  assert.deepEqual((await run(q)).fy.mean,[120]);
  // Register allocations have their own FY, independent of participating cost lines' schedule.
  pkg.scenario.settings.outputBasis='BY';
  pkg.scenario.lines=pkg.scenario.lines.filter(l=>l.id==='equipment');
  pkg.scenario.settings.layers.riskReg=true;
  pkg.scenario.settings.riskEvents=[{
    id:'replacement',name:'Fixed FY replacement',activeCase:'untreated',
    untreated:{probability:1,low:40,high:40},mitigated:{probability:0,low:0,high:0},
    mitigation:'',overlap:'Separate FY commitment',allocations:[{id:'spares',wbs:'1.3',appn:'3400',fy:2028,percent:100}]
  }];
  await load(q,pkg);r=await run(q);
  assert.deepEqual(r.fy.keys,['FY2026','FY2027','FY2028']);
  assert.deepEqual(r.fy.mean,[0,100,40]);assert.equal(r.summary.mean,140);
  assert.deepEqual(r.wbs.mean.slice(0,3),[0,100,40]);
  console.log('F08 PASS',b.version(),'BY $120 moves one FY plus $30 extension; TY $144/$45, joint endpoints $120/$189, seeded replay, p=0 and layer off');
 }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
