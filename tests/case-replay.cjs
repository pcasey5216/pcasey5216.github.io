// Compare the local standalone build against an archived entry in fresh offline profiles.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),os=require('node:os'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
const expected={
  Aggressive:[14244,18658,204283864.71],
  Baseline:[10598,16748,212609424.38],
  Conservative:[5397,12281,224963986.18]
};
const entry=path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html');
const [out,old]=process.argv.slice(2);
const median=(values)=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
async function load(p,c){
  await p.locator('#packFile').setInputFiles({name:'stock.case.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({type:'CASE_SCENARIO_PACKAGE',schemaVersion:1,scenario:{...c.payload,name:c.name}}))});
  await p.locator('#btnImportApply').waitFor();
  await p.selectOption('#importMode','REPLACE');await p.click('#btnImportApply');
  await p.waitForSelector('#btnImportApply',{state:'hidden'});await p.click('#tab-inputs');
}
async function simulate(p){
  return p.evaluate(async()=>{
    const started=performance.now();
    await run();
    if(!diag.lastRunOk)throw Error('Unsuccessful simulation');
    const rendered=performance.now();
    const {meta:m,summary,totals:t,fy}=lastResultsFull;
    const warnings=validateInputs().warnings;
    if(typeof caseReview!=='undefined')await caseReview.ready();
    const readyMs=performance.now()-started;
    const floor=Math.ceil(t[Math.ceil(.8*t.length)-1]*100),count=x=>t.filter(v=>v<=x).length;
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(t))))).map(v=>v.toString(16).padStart(2,'0')).join('');
    return {runId:m.runId,seed:m.seed,n:m.iterations,basis:m.outputBasis,method:m.methodVersion,engine:m.engineVersion,sampling:m.sampling,baseFY:m.baseYearFY,layers:m.layers,summary,fy,warnings,trialsSHA256:hash,covered:[count(2e8),count(2.15e8),floor/100],at:count(floor/100),below:count((floor-1)/100),ms:m.ms,renderMs:rendered-started,readyMs};
  });
}
async function measure(b,file){
  const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',offline:true});
  const problems=[];
  p.on('pageerror',e=>problems.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))problems.push(r.url())});
  try{
    await p.goto(pathToFileURL(path.resolve(file)).href);
    if(await p.locator('#btnWelcomeClose').isVisible())await p.click('#btnWelcomeClose');
    const cases=await p.evaluate(()=>buildReviewPackFromExample().scenarios);
    const runs={Starter:await simulate(p)},timing=[];
    for(const c of cases){
      const label=c.name.split('—').pop().trim();
      await load(p,c);
      const s=runs[label]=await simulate(p);
      assert.deepEqual([s.seed,s.n,s.basis,s.sampling,s.baseFY],[24680,20000,'TY','LHS',2027]);
      assert.deepEqual(s.covered,expected[label]);assert.equal(s.at,16000);assert.equal(s.below,15999);
      if(label==='Baseline')for(let i=0;i<7;i++){
        const {ms,renderMs,readyMs,trialsSHA256}=await simulate(p);
        assert.equal(trialsSHA256,s.trialsSHA256);timing.push({ms,renderMs,readyMs});
      }
    }
    assert.deepEqual(problems,[]);
    const medians=Object.fromEntries(['ms','renderMs','readyMs'].map(k=>[k,median(timing.map(v=>v[k]))]));
    console.log(path.basename(file),medians);
    return {file:path.basename(file),sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),runs,timing,medians};
  }finally{await p.close()}
}
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const result={browser:b.version(),node:process.version,cpu:os.cpus()[0].model,platform:os.platform(),before:old?await measure(b,old):undefined,after:await measure(b,process.env.CASE_HTML||entry)};
    if(old)for(const k of Object.keys(result.before.runs)){
      for(const field of ['summary','fy','covered','trialsSHA256','n','method','warnings','layers','sampling','basis','baseFY','seed'])
        assert.deepEqual(result.before.runs[k][field],result.after.runs[k][field],k+' '+field);
    }
    if(out)fs.writeFileSync(out,JSON.stringify(result,null,2));
    console.log('PASS starter and three bundled scenarios, count at floor and preceding cent, repeated-seed replay.');
  }finally{await b.close()}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={load,simulate};
