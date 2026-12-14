const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const url = process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href;
const click = (p,s)=>p.locator(s).evaluate(el=>el.click());
const state = p=>p.evaluate(()=>JSON.parse(localStorage.getItem('case_v4_0_state')));
const name = 'Δ engines, "North"\r\nsecond line\nthird line';
async function preview(p,name,text,type){
  await p.locator('#packFile').setInputFiles({name,mimeType:type,buffer:Buffer.from(text)});
  await p.locator('#btnImportApply').waitFor({state:'visible'});
}
async function replace(p){
  assert.equal(await p.locator('#btnImportApply').isEnabled(),true);
  await p.locator('#importMode').selectOption('REPLACE');
  await click(p,'#btnImportApply');
}
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,channel:process.env.CHROME_PATH?undefined:'chrome'});
  try{
    const p=await b.newPage();p.setDefaultTimeout(7000);await p.goto(url);
    const line = {id:'csv-line',name,wbs:'',appn:'3400',baseCost:100,dist:'DET',lowPct:0,highPct:0,start:'2026-10-01',end:'2027-09-30',corrGroup:'',inflRule:'OFF'};
    const model={settings:{baseYearFY:2026,seed:42,iterations:200},wbsTemplateId:'mil881f_appB_electronics_avionics_generic',vars:[{id:'qty',name:'QTY',unit:'COUNT',value:2}],lines:[line]};
    await preview(p,'model.json',JSON.stringify(model),'application/json');
    await replace(p);
    const [d]=await Promise.all([p.waitForEvent('download'),click(p,'#btnDlLines')]);
    const csv=await fs.readFile(await d.path(),'utf8');
    assert.match(csv,/^\uFEFF[^\uFEFF]/,"Exactly one UTF-8 mark for Excel");
    assert.ok(csv.includes('"Δ engines, ""North""\r\nsecond line\nthird line"'));
    await preview(p,'lines.csv',csv,'text/csv');
    await replace(p);
    const restored=await state(p);
    assert.equal(restored.lines.length,1);
    assert.equal(restored.lines[0].name,name);
    assert.equal(restored.lines[0].id,line.id);
    assert.equal(restored.lines[0].inflRule,'OFF');
    assert.equal(restored.lines[0].corrGroup,'');
    assert.equal(restored.settings.seed,42);
    assert.equal(restored.vars[0].id,'qty');
    assert.equal(restored.wbsTemplateId,model.wbsTemplateId);
    await preview(p,'old.csv','\uFEFFLineID,LineName,Cost,Distribution\r\noriginal,"pump, cold",123,DET\r\n','text/csv');
    await replace(p);
    assert.equal((await state(p)).lines[0].id,'original');
    const before=(await state(p)).lines;
    const h='LineName,Cost,Distribution\n';
    for(const [text,issue] of [
      [h+'ok,1,DET\n"broken\nrow,2,DET','field 1'],
      [h+'ok,1,DET\nbad"quote,2,DET','field 1'],
      [h+'"stray"text,2,DET','field 1'],
      [h+'ok,1,DET\nshort,2','fields'],
      ['schema_version,lineId,name,base_cost,dist_type\n999,a,alpha,1,DET','schema'],
      ['lineId,name,base_cost,dist_type,fx_json\na,alpha,1,DET,broken','fx_json'],
      [h+'ok,1,DET\nwrong,abc,DET','base_cost']
    ]){
      await preview(p,'invalid.csv',text,'text/csv');
      assert.equal(await p.locator('#btnImportApply').isDisabled(),true,issue);
      assert.ok((await p.locator('#importBackdrop').innerText()).toLowerCase().includes(issue),issue);
      await click(p,'#btnImportClose');
      assert.deepEqual((await state(p)).lines,before);
    }
    console.log('B10 PASS',b.version(),'quoted CRLF/LF, comma, escaped quotes, Unicode, IDs, legacy headers, seven atomic malformed-file cases');
  }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
