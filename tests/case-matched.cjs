// Synthetic timing pilot. No people or customer work. Each measured pair
// shares the exact same input package, in opposite orders on successive pairs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {load,simulate}=require('./case-replay.cjs');
const [old,report]=process.argv.slice(2);
const entries={before:path.resolve(old),after:path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')};
const setup={viewport:{width:1440,height:900},reducedMotion:'reduce',offline:true};
const errors=[];
async function fresh(b,file){
  const p=await b.newPage(setup);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  await p.goto(pathToFileURL(file).href);
  if(await p.isVisible('#btnWelcomeClose'))await p.click('#btnWelcomeClose');
  return p;
}
async function measure(b,file,scenario){
  const p=await fresh(b,file);
  try{
    await load(p,scenario);
    const edit=await p.evaluate(async()=>{
      const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      await frames();
      const line=state.lines.find(l=>l.baseMode==='NUMBER'&&l.baseCost>0);
      const amount=line.baseCost;
      const field=()=>Array.from(document.querySelectorAll('#linesTbody tr')).find(r=>r.dataset.id===line.id).querySelector('[data-k="baseCost"]');
      function enter(v){
        const x=field();x.focus({preventScroll:true});x.value=String(v);
        for(const k of ['input','change'])x.dispatchEvent(new Event(k,{bubbles:true}));
        x.blur();
      }
      const start=performance.now();
      enter(amount+1000);
      const handler=performance.now()-start;
      await frames();
      const paint=performance.now()-start;
      if(line.baseCost!==amount+1000)throw Error('Edit was not applied');
      enter(amount);await frames();
      if(line.baseCost!==amount)throw Error('Input reset failed');
      document.querySelector('#inBudget').value='200M';
      return {load:performance.getEntriesByType('navigation')[0].loadEventEnd,handler,paint,line:line.wbs,amount};
    });
    const run=await simulate(p);
    assert.deepEqual(run.covered,[10598,16748,212609424.38]);
    const review=await p.evaluate(async()=>{
      if(typeof caseReview==='undefined')return null;
      const start=performance.now();
      document.querySelector('#tab-checks').click();
      document.querySelector('#reviewRun').click();
      while(!document.querySelector('#reviewRows button')){
        if(performance.now()-start>5000)throw Error('No review record');
        await new Promise(r=>setTimeout(r,5));
      }
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      return performance.now()-start;
    });
    return {...edit,review,engine:run.ms,results:run.renderMs,ready:run.readyMs,trialDigest:run.trialsSHA256,seed:run.seed,count:run.n,run:run.runId,point:run.summary.pe};
  }finally{await p.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const source=await fresh(b,entries.before);
    const scenario=await source.evaluate(()=>buildReviewPackFromExample().scenarios.find(c=>c.name.endsWith('Baseline')));
    await source.close();
    let digest;const all=[];
    for(let i=-1;i<7;i++){
      const row={};
      for(const key of i%2?['after','before']:['before','after']){
        const sample=row[key]=await measure(b,entries[key],scenario);
        digest??=sample.trialDigest;assert.equal(sample.trialDigest,digest);
      }
      if(i>=0)all.push(row);
    }
    assert.deepEqual(errors,[]);
    const medians={};
    for(const [key,file] of Object.entries(entries)){
      const fields=['load','handler','paint','engine','results','ready','review'];
      medians[key]=Object.fromEntries(fields.map(n=>[n,all.map(r=>r[key][n]).sort((a,b)=>a-b)[3]]));
      medians[key].sha256=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    }
    fs.writeFileSync(report,JSON.stringify({medians,setup,browser:b.version(),node:process.version,host:os.platform(),cpu:os.cpus()[0].model,all},null,2));
    console.log('PASS',medians);
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
