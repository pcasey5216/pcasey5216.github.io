const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const url = process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href;
const model = {
  settings:{baseYearFY:2026, outputBasis:'BY', iterations:200, seed:12345},
  lines:[{id:'rate-line',name:'Labor',baseMode:'FORMULA',baseExpr:'RATE',baseCost:100,dist:'DET',appn:'3400',start:'2026-01-01',end:'2026-02-01'}],
  vars:[{id:'rate',name:'RATE',unit:'RATE',type:'SCALAR',basis:'BY',byFY:null,value:100,dist:'DET'}],
  inflationTables:{'3400':{label:'Fictional',levels:{FY1950:50,FY2020:80,FY2026:100}}}
};
const click = (p,s) => p.locator(s).evaluate(el=>el.click());
async function load(p,obj){
  await p.locator('#packFile').setInputFiles({name:'case.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
  await p.locator('#btnImportApply').waitFor({state:'visible'});
  await click(p,'#btnImportApply');
}
async function check(p, byFY, cost){
  await click(p,'#btnRun');
  await p.waitForFunction(() => /^\$/.test(document.querySelector('#statMean .v').textContent.trim()));
  assert.equal(Number((await p.locator('#statMean .v').textContent()).replace(/[^\d.-]/g,'')),cost);
  const rec = await p.evaluate(()=>JSON.parse(localStorage.getItem('case_v4_0_state')).vars[0]);
  assert.equal(rec.byFY, byFY);
  assert.equal(await p.locator('#varsTbody [data-k="byFY"]').inputValue(), byFY===null?'':String(byFY));
}
async function changeYear(p,year){
  await p.locator('#varsTbody [data-k="byFY"]').evaluate((el,v)=>{
    el.value=v; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}));
  },year);
}
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH, channel:process.env.CHROME_PATH?undefined:'chrome'});
  try{
    const p=await b.newPage(); p.setDefaultTimeout(7000); await p.goto(url);
    await load(p,model); await check(p,null,100);
    await p.reload(); await check(p,null,100);
    p.once('dialog',d=>d.accept('Inherited year'));
    await click(p,'#btnScenarioSaveAs');
    await changeYear(p,'2020'); await check(p,2020,125);
    await click(p,'#btnScenarioLoad'); await check(p,null,100);
    await changeYear(p,'2026'); await check(p,2026,100);
    await changeYear(p,'1950'); await check(p,1950,200);
    assert.equal(await p.locator('[data-act="confirmByFY"]').count(),0);
    await click(p,'#btnPackExport');
    const [d] = await Promise.all([p.waitForEvent('download'), click(p,'#btnPkgExportDownload')]);
    const pkg = JSON.parse(await fs.readFile(await d.path(),'utf8'));
    const q=await b.newPage(); await q.goto(url); await load(q,pkg); await check(q,1950,200);
    assert.equal(await q.locator('[data-act="confirmByFY"]').count(),0);
    await load(q,{...model,vars:[{...model.vars[0],byFY:1950}]});
    await check(q,1950,200);
    assert.equal(await q.locator('[data-act="confirmByFY"]').count(),1);
    await click(q,'[data-act="confirmByFY"]'); await q.reload(); await check(q,1950,200);
    assert.equal(await q.locator('[data-act="confirmByFY"]').count(),0);
    await changeYear(q,''); await check(q,null,100);
    await load(q,{...model,vars:[{...model.vars[0],byFY:2020}],inflationTables:{'3400':{label:'only one index',levels:{FY2026:100}}}});
    await check(q,2020,100);
    console.log('B06 PASS',b.version(),'inherited $100, explicit 1950 $200, explicit 2020 $125, same year and missing index $100, legacy FY1950 review');
  }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
