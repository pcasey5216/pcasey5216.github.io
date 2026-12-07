const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const p=await b.newPage();
    const url=process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href;
    await p.goto(url);
    const click=selector=>p.locator(selector).evaluate(el=>el.click());
    const run=async page=>{
      await page.locator('#btnRun').evaluate(el=>el.click());
      await page.waitForFunction(()=>diag.lastRunOk===true);
    };
    const ties=await p.evaluate(()=>[79,100,121].map(b=>fundingDecision({totals:[80,100,100,120],summary:{pe:100,mean:100}},80,'pe',b).probability));
    assert.deepEqual(ties,[0,.75,1]);
    await run(p);
    const budget=await p.evaluate(()=>{
      const input=document.querySelector('#inBudget');
      input.value='100.01';input.dispatchEvent(new Event('input'));input.dispatchEvent(new Event('blur'));
      const cents=readMoneyInput(input);
      input.value='';input.dispatchEvent(new Event('input'));
      const cleared=selectedDecision(getLastResultsForExport());
      input.value='0';input.dispatchEvent(new Event('input'));
      return [cents,cleared.budget,cleared.probability,readMoneyInput(input)];
    });
    assert.deepEqual(budget,[100.01,null,null,0]);
    const original=await p.evaluate(()=>({runId:state.lastMeta.runId,mean:state.lastSummary.mean,inputs:state.lastMeta.inputs}));
    await click('#btnAddRow');
    await p.locator('#decisionPercentile').evaluate(el=>{el.value='75';el.dispatchEvent(new Event('input'));});
    await p.locator('#decisionReference').selectOption('mean',{force:true});
    const [d]=await Promise.all([p.waitForEvent('download'),click('#decisionDownload')]);
    const report=await fs.readFile(await d.path(),'utf8');
    assert.match(report,/P75 funding/);assert.match(report,/relative to expected cost/);
    assert.ok(report.includes(original.runId));assert.match(report,/Marginal FY P80/);
    const embedded=JSON.parse(decodeURIComponent(report.match(/href="data:application\/json;charset=utf-8,([^"]+)"/)[1]));
    assert.equal(embedded.scenario.lines.length,original.inputs.lines.length);
    const clean=await b.newPage();await clean.goto(url);
    await clean.locator('#packFile').setInputFiles({name:'captured.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(embedded))});
    await clean.locator('#btnImportApply').evaluate(el=>el.click());
    await clean.waitForFunction(id=>state.lines[0].id===id,original.inputs.lines[0].id);
    await run(clean);
    assert.equal(await clean.evaluate(()=>state.lastSummary.mean),original.mean);
    await p.reload();
    assert.match(await p.locator('#decisionSummary').textContent(),/P75 funding/);
    console.log('PASS: budget tie 75%, chosen P75, contingency, run identity and exact replay from reported companion.');
  }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
