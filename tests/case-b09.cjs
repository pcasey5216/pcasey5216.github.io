const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const url = process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href;
const click = (p,id) => p.locator(id).evaluate(el=>el.click());
function snapshot(p){
  return p.evaluate(()=>({
    storage:Object.fromEntries(Object.entries(localStorage).sort()),
    session:Object.fromEntries(Object.entries(sessionStorage).sort()),
    view:['#statMean','#statP50','#statP80','#fyTable','#wbsTable','#runStamp','#cdfNote'].map(s=>document.querySelector(s).textContent),
    fields:[...document.querySelectorAll('#linesTbody input,#linesTbody select')].map(el=>el.value),
    scroll:[window.scrollX,window.scrollY],
    open:[...document.querySelectorAll('details[open]')].map(el=>el.id)
  }));
}
async function report(p){
  const [d] = await Promise.all([p.waitForEvent('download'),click(p,'#btnExport')]);
  return fs.readFile(await d.path(),'utf8');
}
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,channel:process.env.CHROME_PATH?undefined:'chrome'});
  try{
    const c=await b.newContext({offline:url.startsWith('file:')});
    const p=await c.newPage(); p.setDefaultTimeout(30000); await p.goto(url);
    await click(p,'#btnRun');
    await p.waitForFunction(()=>diag.lastRunOk===true);
    await p.waitForFunction(()=>/^\$/.test(document.querySelector('#statMean .v').textContent.trim()));
    const originalReport=await report(p);
    for(const id of ['#btnSelfCheck','#btnSelfTest']){
      const before=await snapshot(p);
      const pending=await p.locator(id).evaluate(el=>{el.click();return document.querySelector('#diagPre').textContent;});
      assert.match(pending,/Self-check: Pending/i);
      await p.waitForFunction(()=>['PASS','FAIL'].includes(document.querySelector('#selfTestNote').textContent));
      const detail=await p.locator('#selfTestOut').textContent();
      assert.equal(await p.locator('#selfTestNote').textContent(),'PASS', detail.split('\n').filter(x=>x.startsWith('FAIL')).join('\n'));
      assert.match(detail,/saved inflation override/i);
      assert.deepEqual(await snapshot(p),before);
      assert.equal(await report(p),originalReport);
    }
    // A draft input can be invalid. A quick diagnostic must not commit it or attempt an estimate.
    await p.locator('#inIterations').evaluate(el=>el.value='3');
    const before=await snapshot(p);
    await p.locator('#btnRun').dispatchEvent('click',{shiftKey:true});
    assert.match(await p.locator('#statusBox').textContent(),/Self.check passed/i);
    assert.equal(await p.locator('#inIterations').inputValue(),'3');
    assert.deepEqual(await snapshot(p),before);
    assert.equal(await report(p),originalReport);
    // Inject a broken title into the next disposable frame to prove failures surface in the parent.
    await p.addInitScript(()=>{
      if(window.name.startsWith('CASE-Diagnostic-')) document.addEventListener('DOMContentLoaded',()=>{document.title='Bad fixture title';},{once:true});
    });
    const beforeFailure=await snapshot(p);
    await click(p,'#btnSelfCheck');
    await p.waitForFunction(()=>document.querySelector('#selfTestNote').textContent==='FAIL');
    assert.match(await p.locator('#selfTestOut').textContent(),/FAIL: Page title/);
    assert.deepEqual(await snapshot(p),beforeFailure);
    console.log('B09 PASS',b.version(),url,'two isolated passing suites, injected failure, Shift+Run, immutable report/model/history/storage/view');
  }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
