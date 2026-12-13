const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const p=await b.newPage();
    p.setDefaultTimeout(15000);
    await p.goto(process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href);
    if(await p.locator('#btnWelcomeClose').isVisible()) await p.locator('#btnWelcomeClose').click();
    await p.evaluate(()=>{
      state.lines=[{...newLine(),name:'Assembly',dist:'DET'},{...newLine(),name:'Testing',dist:'DET'}];
      state.vars=[]; render();
    });
    for(let i=0;i<2;i++){
      await p.locator('#linesTbody [data-act=trace]').nth(i).click();
      if(!await p.locator('#buildQtyName').isVisible()) await p.locator('#buildUpDetails > summary').click();
      await p.locator('#buildQtyName').fill('HOURS');
      await p.locator('#buildQtyName').press('Tab');
      if(i===0) await p.locator('#buildQty').fill('20');
      await p.locator('#buildRateName').fill('HOURLY_RATE');
      await p.locator('#buildRateName').press('Tab');
      if(i===0) await p.locator('#buildRate').fill('150');
      await p.locator('#buildUnits').fill('hours');
      await p.locator('#buildBurden').selectOption('Included in rate');
      await p.locator('#buildApply').click();
      assert.match(await p.locator('#traceValue').textContent(),/3,000/);
      await p.keyboard.press('Escape');
    }
    assert.equal(await p.evaluate(()=>state.vars.length),2);
    await p.locator('[data-drawer="varsCard"]').click();
    const rate=p.locator('#varsTbody [data-k=value]').last();
    await rate.fill('175'); await rate.press('Tab');
    await p.locator('#btnRun').click();
    await p.waitForFunction(()=>diag.lastRunOk===true);
    const actual=await p.evaluate(()=>({pe:state.lastSummary.pe,means:state.lastLines.map(x=>x.mean),method:state.lastMeta.inputs.lines[0].boe.buildUp}));
    assert.equal(actual.pe,7000);assert.deepEqual(actual.means,[3500,3500]);
    assert.equal(actual.method.burden,'Included in rate');
    console.log('PASS: 20 hours × $150 = $3,000, shared $175 rate flows to both lines, documented burden.');
  }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
