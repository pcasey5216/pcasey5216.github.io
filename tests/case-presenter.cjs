const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href);
  if(await p.locator('#btnWelcomeClose').isVisible())await p.click('#btnWelcomeClose');
  const result=await p.evaluate(async()=>{
    const steps=getTourSteps('presenter_demo');
    const valid=['5000000','5,000,000','$5,000,000','5M'].map(v=>{
      $('#inBudget').value=v;
      return [readMoneyInput($('#inBudget')),steps[2].waitForState()];
    });
    const invalid=['5,,000','-1','5MMM','12,3','1.123','Infinity','0',''].map(v=>{
      $('#inBudget').value=v;
      return steps[2].waitForState();
    });
    const run=async(corr,seed=12345)=>{
      $('#chkLayerCorr').checked=corr;
      $('#inIterations').value=200;
      $('#inSeed').value=seed;
      $('#btnRun').click();
      while(activeSimulation)await new Promise(r=>setTimeout(r,10));
      return state.lastMeta.runId;
    };
    for(let i=0;i<6;i++)await run(true);
    const rows=state.runHistory.length;
    steps[4].pre();
    await run(true);
    const wrongOff=steps[4].waitForState();
    const a=await run(false);
    const rightOff=steps[4].waitForState();
    steps[6].pre();
    await run(false);
    const wrongOn=steps[6].waitForState();
    await run(true,45678);
    const confounded=steps[6].waitForState();
    const b=await run(true);
    const matched=steps[6].waitForState();
    const totals=Array.from({length:504},(_,i)=>i+1);
    lastResultsFull.totals=totals;lastResultsFull.summary.p80=totals[Math.round(503*.8)];
    $('#inBudget').value='403';updateBudgetProbability();
    const below=$('#budgetTitle').textContent;
    $('#btnUseP80').click();
    return {valid,invalid,rows,wrongOff,rightOff,wrongOn,confounded,matched,ids:[a,b],history:state.runHistory.map(r=>r.runId),
      below,budget:readMoneyInput($('#inBudget')),above:$('#budgetTitle').textContent};
  });
  console.log(result);
  assert.deepEqual(errors,[]);
  assert.deepEqual(result.valid,Array(4).fill([5000000,true]));
  assert.ok(result.invalid.every(x=>!x));
  assert.equal(result.rows,6);
  assert.ok(result.ids.every(id=>id&&result.history.includes(id)));
  assert.ok(!result.wrongOff&&result.rightOff&&!result.wrongOn&&!result.confounded&&result.matched);
  assert.match(result.below,/403.*504.*below/i);assert.equal(result.budget,404);
  assert.match(result.above,/404.*504.*met/i);
  const floors=await p.evaluate(()=>[coverageFloor([1,1,1,1.001],100),coverageFloor([.07,.07,.07,.07],80),coverageFloor([0,0,5,10],50)]);
  assert.deepEqual(floors,[1.01,.07,0]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
