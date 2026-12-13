const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const p=await browser.newPage();
    await p.goto(process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href);
    p.setDefaultTimeout(15000);
    const click=selector=>p.locator(selector).click();
    if(await p.locator('#btnWelcomeClose').isVisible()) await p.locator('#btnWelcomeClose').click();
    await click('#deskScenario');
    await click('#btnExampleLoadLcc');
    await p.locator('#btnExampleClose').click();
    const kitId=await p.evaluate(()=>state.lines.find(l=>l.baseExpr==='KITS * KIT_UNIT_COST').id);
    await p.locator('#linesTbody tr').filter({has:p.locator('input[data-k=name][value="Production Kits (ƒx)"]')}).locator('[data-act=trace]').click();
    assert.match(await p.locator('#traceEquation').textContent(),/KITS \* KIT_UNIT_COST/);
    await p.locator('[data-boe=source]').fill('Fictional unit quote, revision A');
    await p.locator('[data-boe=source]').press('Tab');
    await p.locator('#traceInputs button').filter({hasText:'KIT_UNIT_COST'}).click();
    assert.match(await p.locator('#traceVariable').textContent(), /Production Kits.*Spares/);
    await p.locator('#traceVariable button').filter({hasText:'Spares'}).click();
    assert.match(await p.locator('#traceEquation').textContent(), /SPARES_PCT/);
    await p.keyboard.press('Escape');
    await click('#btnRun');
    await p.waitForFunction(()=>diag.lastRunOk===true);
    const pack=await p.evaluate(()=>buildScenarioPackageFromState(state));
    assert.match(JSON.stringify(pack),/Fictional unit quote, revision A/);
    await p.evaluate(id=>{state.lines.find(l=>l.id===id).boe.source='Later draft';saveState();},kitId);
    await click('#tab-charts');
    await click('#runTables > summary');
    const trace=p.locator('[data-result-trace]').filter({hasText:'Production Kits'});
    if(!await trace.isVisible()) await p.locator('#lineResultsCard .cardHeader h2').click();
    await trace.click();
    assert.equal(await p.locator('[data-boe=source]').inputValue(),'Fictional unit quote, revision A');
    assert.equal(await p.locator('[data-boe=source]').getAttribute('readonly'),'');
    assert.match(await p.locator('#traceValue').textContent(),/Run mean/);
    const q=await browser.newPage();
    await q.goto(p.url());
    await q.locator('#packFile').setInputFiles({name:'model.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});
    await q.locator('#btnImportApply').evaluate(b=>b.click());
    await q.waitForFunction(id=>state.lines.some(l=>l.id===id),kitId);
    assert.equal(await q.evaluate(id=>state.lines.find(l=>l.id===id).boe.source,kitId),'Fictional unit quote, revision A');
    console.log('PASS: shared-input consumers, editable evidence, frozen run trace and clean-profile transfer.');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
