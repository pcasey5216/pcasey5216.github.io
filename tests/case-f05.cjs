const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const url=process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href;
const click=(p,s)=>p.locator(s).evaluate(el=>el.click());
async function load(p,obj){
  await p.locator('#packFile').setInputFiles({name:'fiscal.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
  await p.locator('#btnImportApply').waitFor({state:'visible'});
  await click(p,'#btnImportApply');
}
async function run(p){
  const prev=await p.evaluate(()=>state.lastMeta?.runId || null);
  await click(p,'#btnRun');
  await p.waitForFunction(last=>state.lastMeta?.runId && state.lastMeta.runId!==last,prev);
  return p.evaluate(()=>({fy:state.lastFy,stats:state.lastSummary,wbs:state.lastWbs.byFy,lines:state.lastLines}));
}
async function download(p,id){
  const [d]=await Promise.all([p.waitForEvent('download'),click(p,id)]);
  return fs.readFile(await d.path(),'utf8');
}
const model={
  settings:{iterations:200,seed:1122,sampling:'MC',baseYearFY:2026,outputBasis:'BY'},
  vars:[{name:'QTY',type:'FY_SERIES',unit:'COUNT',series:{FY2026:2,FY2027:3,FY2028:5}},
    {name:'RATE',type:'SCALAR',unit:'RATE',basis:'BY',byFY:null,value:10,dist:'DET'}],
  lines:[{id:'install',name:'Install',wbs:'1.1',appn:'3400',baseMode:'FORMULA',baseExpr:'QTY * RATE',baseCost:100,dist:'DET',
    start:'2037-10-01',end:'2038-09-30'}],
  inflationTables:{'3400':{label:'fixture',levels:{FY2026:1,FY2027:1.2,FY2028:1.5}}}
};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
async function main(){
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH,channel:process.env.CHROME_PATH?undefined:'chrome'});
 try{
  const p=await b.newPage();await p.goto(url);await load(p,model);
  let result=await run(p);
  assert.deepEqual(result.fy.keys,['FY2038']); near(result.stats.pe,100);
  await click(p,'#linesTbody [data-act="fxedit"]');
  await p.locator('#fxFiscalDriver').selectOption('QTY');
  await p.waitForFunction(()=>document.querySelector('#fxPreview').textContent.includes('FY2027'));
  await click(p,'#fxSave');
  result=await run(p);
  assert.deepEqual(result.fy.keys,['FY2026','FY2027','FY2028']);
  assert.deepEqual(result.fy.mean,[20,30,50]); near(result.stats.pe,100);
  assert.deepEqual(result.wbs.mean.slice(0,3),[20,30,50]);
  const csv=await download(p,'#btnExport');assert.match(csv,/FY2027,30,30/);assert.match(csv,/fyDriver/);
  await click(p,'#btnPackExport');
  const pkg=JSON.parse(await download(p,'#btnPkgExportDownload'));assert.equal(pkg.scenario.lines[0].fyDriver,'QTY');
  const q=await b.newPage();await q.goto(url);await load(q,pkg);
  assert.deepEqual((await run(q)).fy.mean,[20,30,50]);
  pkg.scenario.settings.outputBasis='TY';
  await load(q,pkg);result=await run(q);assert.deepEqual(result.fy.mean,[20,36,75]);near(result.stats.pe,131);
  pkg.scenario.settings.outputBasis='BY';pkg.scenario.vars[1].dist='UNIF';pkg.scenario.vars[1].lowPct=-50;pkg.scenario.vars[1].highPct=50;
  await load(q,pkg);result=await run(q);
  near(result.fy.mean[0]/2,result.fy.mean[1]/3);near(result.fy.mean[1]/3,result.fy.mean[2]/5);
  near(result.fy.p80[0]/2,result.fy.p80[2]/5);near(result.wbs.mean[1],result.fy.mean[1]);
  assert.ok(result.stats.stdev>0);
  const [orig]=pkg.scenario.lines;
  pkg.scenario.lines=[{...orig,baseExpr:'QTY ^ 2 * RATE'}, {...orig,id:'allowance',name:'Allowance',fyDriver:'',baseExpr:'LINE1 * 0.1'}];
  pkg.scenario.vars[1].dist='DET';await load(q,pkg);result=await run(q);
  near(result.stats.pe,418);assert.deepEqual(result.fy.mean,[40,90,250,38]);
  console.log('F05 PASS',b.version(),'scalar $100 in FY2038, direct BY $20/$30/$50, TY $20/$36/$75, shared-rate trials and nonlinear reference $418');
 }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
