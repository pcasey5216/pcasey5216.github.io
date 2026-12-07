// Installs no dependencies. Use Playwright and the browser engines available on the test machine.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const { chromium, firefox } = require('playwright');

const html = process.env.CASE_HTML || path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html');
const common = {iterations:10000, seed:17, sampling:'MC', baseYearFY:2026, outputBasis:'BY',
  layers:{varUnc:true,costUnc:false,corr:false,scheduleUnc:false,riskReg:false}};
const fy26 = {start:'2025-10-01',end:'2026-09-30'};
const fy27 = {start:'2026-10-01',end:'2027-09-30'};
const numericLine = (id,name,wbs,baseCost,dates)=>({id,name,wbs,baseCost,baseMode:'NUMBER',appn:'3400',dist:'DET',lowPct:0,highPct:0,...dates});
const table = { '3400': {label:'Fictional index levels',levels:{FY2020:80,FY2026:100,FY2027:125}} };
const deterministic = {
  settings:{...common,outputBasis:'TY'},wbsTemplateId:'',inflationTables:table,
  vars:[{id:'units',name:'UNITS',unit:'COUNT',value:3},{id:'rate',name:'RATE',unit:'RATE',basis:'BY',byFY:2020,value:80}],
  lines:[{...numericLine('assembly','Assembly','1.1',0,{start:fy26.start,end:fy27.end}),baseMode:'FORMULA',baseExpr:'UNITS * RATE',
    phasing:{type:'CUSTOM_FY',start:fy26.start,end:fy27.end,fy:{FY2026:40,FY2027:60}}},
    {...numericLine('fee','Permit fee','1.2',40,fy27),inflRule:'OFF'}]
};
function repairModel(seed){
  return {
    settings:{...common,seed},wbsTemplateId:'',inflationTables:{},
    vars:[{id:'draw',name:'DRAW',type:'SCALAR',unit:'COUNT',value:0.5,dist:'UNIF',lowPct:-100,highPct:100}],
    lines:[numericLine('setup','Setup','1.1',100,fy26),numericLine('build','Build','1.2',900,fy27),
      {...numericLine('repair','Conditional repair','1.3',0,fy27),baseMode:'FORMULA',baseExpr:'400 * CEIL(MAX(0, DRAW - 0.75))'}]
  };
}
const click = (p,s)=>p.locator(s).evaluate(el=>el.click());
const closeTo=(v,target,tolerance,label)=>assert.ok(Number.isFinite(v) && Math.abs(v-target)<=tolerance,
  label + ': observed ' + v + ', reference ' + target + ', tolerance ' + tolerance);
function values(csv,label){
  const row = csv.split(/\r?\n/).find(line=>line.startsWith(label+','));
  assert.ok(row,'missing CSV row '+label);
  return row.split(',').slice(1).map(Number);
}
async function task(p,model,budget){
  const start=performance.now();
  const pkg={type:'CASE_SCENARIO_PACKAGE',schemaVersion:1,scenario:{...model,name:'Fictional reference estimate'}};
  await p.locator('#packFile').setInputFiles({name:'reference.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pkg))});
  await p.locator('#btnImportApply').waitFor({state:'visible'});
  assert.equal(await p.locator('#btnImportApply').isEnabled(),true);
  await click(p,'#btnImportApply');
  await click(p,'#btnRun');
  await p.waitForFunction(()=>/^\$/.test(document.querySelector('#statMean .v').textContent.trim()) &&
    document.querySelector('#statusBox strong').textContent.includes('Done'));
  const displayed=Number((await p.locator('#statMean .v').textContent()).replace(/[^\d.-]/g,''));
  await p.locator('#inBudget').evaluate((el,value)=>{
    el.value=String(value);
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
  },budget);
  const bp = /≈\s*([\d.]+)%/.exec(await p.locator('#budgetTitle').textContent());
  assert.ok(bp,'missing budget probability');
  const [d]=await Promise.all([p.waitForEvent('download'),click(p,'#btnExport')]);
  const csv=await fs.readFile(await d.path(),'utf8');
  const mean=values(csv,'Mean')[0], p50=values(csv,'P50')[0], p80=values(csv,'P80')[0], pe=values(csv,'PointEstimate')[0];
  closeTo(displayed,mean,0.501,'displayed/exported mean');
  assert.equal(values(csv,'Seed')[0],model.settings.seed);
  assert.equal(values(csv,'Iterations')[0],10000);
  assert.ok(csv.includes('ModelFingerprint,') && csv.includes('RunID,'));
  const [wbsMean,wbs50,wbs80]=values(csv,'Total');
  closeTo(wbsMean,mean,0.005,'WBS total mean'); closeTo(wbs50,p50,0.005,'WBS P50'); closeTo(wbs80,p80,0.005,'WBS P80');
  return {mean,p50,p80,pe,prob:Number(bp[1]),fy26:values(csv,'FY2026'),fy27:values(csv,'FY2027'),ms:Math.round(performance.now()-start)};
}
async function pilot(b,url,surface,engine){
  const c=await b.newContext({offline:surface==='file'});
  const p=await c.newPage();
  const network=[];
  p.on('request',r=>{if(/^https?:/.test(r.url())) network.push(r.url());});
  try{
    await p.goto(url);
    const fixed=await task(p,deterministic,385);
    for(const key of ['mean','p50','p80','pe']) closeTo(fixed[key],385,0.005,key);
    closeTo(fixed.fy26[0],120,0.005,'FY2026');closeTo(fixed.fy27[0],265,0.005,'FY2027');
    assert.equal(fixed.prob,100);
    const risks=[];
    // Analytical reference: 1000 + 400 * Bernoulli(1/4).
    const se=Math.sqrt(0.25*0.75/10000);
    for(const seed of [17,241,12345]){
      const r=await task(p,repairModel(seed),1000);
      closeTo(r.mean,1100,4*400*se,'repair-case mean');
      closeTo(r.fy26[0],100,0.005,'setup');closeTo(r.fy27[0],1000,4*400*se,'repair FY mean');
      closeTo(r.fy27[1],1300,0.005,'repair FY marginal P80');
      assert.equal(r.pe,1000);assert.equal(r.p50,1000);assert.equal(r.p80,1400);
      closeTo(r.prob,75,4*100*se+0.05,'budget probability');
      closeTo(r.prob,100*(1-(r.mean-1000)/400),0.051,'frequency implied by mean');
      risks.push({seed,mean:r.mean,prob:r.prob,ms:r.ms});
    }
    if(surface==='file') assert.deepEqual(network,[]);
    console.log(JSON.stringify({engine,version:b.version(),surface,fixed,risks}));
  }finally{await b.close();}
}
async function main(){
  const bytes=await fs.readFile(html);
  console.log('Artifact SHA-256',createHash('sha256').update(bytes).digest('hex'));
  const server=http.createServer((req,res)=>{
    if(req.url!=='/case.html'){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(bytes);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    for(const name of (process.env.CASE_PILOT_BROWSERS || 'chrome').split(',')){
      for(const [surface,url] of [['file',pathToFileURL(html).href],['loopback','http://127.0.0.1:'+server.address().port+'/case.html']]){
        const b=name==='firefox'?await firefox.launch():await chromium.launch({channel:name});
        await pilot(b,url,surface,name);
      }
    }
  }finally{await new Promise(resolve=>server.close(resolve));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
