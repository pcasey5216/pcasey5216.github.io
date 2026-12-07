// Offline Chromium UI smoke. Add --benchmark to time the starter, RAVENSHIELD and 100-line fixtures.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const html = pathToFileURL(process.env.CASE_HTML || path.resolve(__dirname, '../Cost_Analysis_Simulation_Engine.html')).href;
const launch = () => chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
const click = (p, s) => p.locator(s).evaluate(el=>el.click());
const setN = (p,n) => p.locator('#inIterations').evaluate((el,v)=>{
  el.value = String(v); el.dispatchEvent(new Event('change', {bubbles:true}));
}, n);
async function run(p) {
  await click(p,'#btnRun');
  await p.waitForFunction(()=>diag.lastRunOk !== null, null, {timeout:180000});
  return p.evaluate(()=>({
    ok:diag.lastRunOk, status:document.querySelector('#statusBox').innerText,
    meta:state.lastMeta, summary:state.lastSummary, fy:state.lastFy
  }));
}

async function regression(){
  const b = await launch();
  try {
    const p = await b.newPage({offline:true, viewport:{width:1440,height:900}});
    await p.goto(html);
    await setN(p,200);
    const worker = await run(p);
    assert.ok(worker.ok, worker.status);
    assert.equal(worker.meta.execution,'Web Worker');
    assert.equal(worker.meta.iterations,200);
    assert.equal(worker.meta.referenceIterations,0);
    assert.equal(await p.evaluate(()=>lastResultsFull.totals.length),200);
    await p.locator('#includeConvergenceReference').evaluate(el=>{el.checked=true;});
    const reference = await run(p);
    assert.equal(reference.meta.referenceIterations,10000);
    assert.deepEqual(reference.summary, worker.summary);
    await p.locator('#includeConvergenceReference').evaluate(el=>{el.checked=false;});
    await setN(p,200000);
    await click(p,'#btnRun');
    await p.waitForFunction(()=>!document.querySelector('#runProgress').hidden);
    const cancelMs = await p.evaluate(()=>{
      const start=performance.now();
      document.querySelector('#btnCancelRun').click();
      return performance.now()-start;
    });
    assert.ok(cancelMs<250, 'worker cancel latency ' + cancelMs);
    assert.equal(await p.evaluate(()=>state.lastMeta.runId),reference.meta.runId);
    await setN(p,200);
    const successor = await run(p);
    assert.notEqual(successor.meta.runId, reference.meta.runId);
    assert.deepEqual(successor.summary,worker.summary);
    await p.evaluate(()=>{window.Worker = undefined;});
    const fallback = await run(p);
    assert.equal(fallback.meta.execution, 'Chunked fallback');
    assert.deepEqual(fallback.summary, worker.summary);
    assert.deepEqual(fallback.fy, worker.fy);
    await setN(p,200000);
    await click(p,'#btnRun');
    await p.waitForFunction(()=>!document.querySelector('#runProgress').hidden);
    await setN(p,200);
    const superseding = await run(p);
    assert.equal(superseding.meta.iterations,200);
    assert.deepEqual(superseding.summary,worker.summary);
    await p.waitForTimeout(100);
    assert.equal(await p.evaluate(()=>state.lastMeta.runId),superseding.meta.runId);
    console.log('PASS offline worker, opt-in convergence, cancel, chunked replay and supersession', b.version(), {cancelMs});
  } finally { await b.close(); }
}

async function benchmark(kind, trials){
  const b = await launch();
  try {
    const p = await b.newPage({offline:true, viewport:{width:1440,height:900}});
    await p.goto(html);
    await p.evaluate(kind=>{
      if(kind === 'raven') Object.assign(state, buildFullLccExamplePayloads().base);
      if(kind === '100-line'){
        state.wbsTemplateId='';
        state.vars=[];
        state.lines=Array.from({length:100},(_,i)=>({
          ...newLine(), id:'bench-'+i, name:'Cost '+i, wbs:(1+Math.floor(i/10))+'.'+(1+i%10),
          baseMode:'NUMBER', baseCost:1000+i, dist:'TRI', lowPct:-20, highPct:40,
          start:'2025-10-01', end:'2035-09-30', phase:'PARTIAL_FISCAL',
          phasing:{type:'FLAT', start:'2025-10-01', end:'2035-09-30', fy:{}}
        }));
      }
      state.settings.sampling='LHS'; state.settings.seed=12345;
      render();
    },kind);
    await setN(p,trials);
    const count=process.env.CASE_BENCH_REPEATS ? Number(process.env.CASE_BENCH_REPEATS) : 3;
    const runs=[];
    for(let i=0;i<=count;i++){
      const m = await p.evaluate(async()=>{
        const entries=[];
        const observer=new PerformanceObserver(list=>entries.push(...list.getEntries()));
        observer.observe({entryTypes:['longtask']});
        const start=performance.now();
        const progress=document.querySelector('#runProgress');
        let first=null, preparation=null, advancing=null;
        const changes=new MutationObserver(()=>{
          if(progress && !progress.hidden){
            if(first===null) first=performance.now()-start;
            if(preparation===null && /Preparing (?:samples|Latin hypercube)/.test(progress.textContent)) preparation=performance.now()-start;
            if(advancing===null && /Simulating/.test(progress.textContent)) advancing=performance.now()-start;
          }
        });
        if(progress) changes.observe(progress,{attributes:true, childList:true, subtree:true});
        document.querySelector('#btnRun').click();
        while(diag.lastRunOk===null) await new Promise(r=>setTimeout(r,10));
        const end=performance.now();
        await new Promise(r=>setTimeout(r,60));
        entries.push(...observer.takeRecords());
        observer.disconnect(); changes.disconnect();
        if(!diag.lastRunOk) throw Error(document.querySelector('#statusBox').innerText);
        const long=entries.filter(e=>e.startTime<end && e.startTime+e.duration>=start);
        return {ms:end-start,firstFeedbackMs:first,firstPreparationMs:preparation,firstTrialProgressMs:advancing,longTasks:long.length,
          longestTaskMs:Math.max(0,...long.map(e=>e.duration)),lines:state.lines.length, FYs:state.lastFy.keys.length,
          execution:state.lastMeta.execution || 'Synchronous', mean:state.lastSummary.mean};
      });
      if(i) runs.push(m);
    }
    let peakRendererMiB=null;
    if(process.platform === 'win32'){
      const cdp=await b.newBrowserCDPSession();
      const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
      const ids=processInfo.filter(p=>p.type==='renderer').map(p=>p.id);
      if(ids.length){
        const peak=execFileSync('powershell.exe',['-NoProfile','-Command',
          '(Get-Process -Id '+ids.join(',')+' | Measure-Object -Property PeakWorkingSet64 -Maximum).Maximum'],{encoding:'utf8'});
        peakRendererMiB=Math.round(Number(peak.trim())/1048576);
      }
    }
    const median=field=>{
      const values=runs.map(r=>r[field]).filter(Number.isFinite).sort((a,b)=>a-b);
      return values.length ? Math.round(values[Math.floor(values.length/2)]*10)/10 : null;
    };
    const last=runs.at(-1);
    if(kind==='100-line') assert.equal(last.FYs,10,'benchmark spans ten fiscal years');
    console.log(JSON.stringify({browser:b.version(),kind,trials,lines:last.lines,FYs:last.FYs,execution:last.execution,
      medianMs:median('ms'),firstFeedbackMs:median('firstFeedbackMs'),firstPreparationMs:median('firstPreparationMs'),firstTrialProgressMs:median('firstTrialProgressMs'),
      medianLongTasks:median('longTasks'),medianLongestTaskMs:median('longestTaskMs'),peakRendererMiB,mean:last.mean}));
  } finally { await b.close(); }
}

(async()=>{
  if(process.argv.includes('--benchmark')){
    for(const kind of ['starter','raven','100-line']){
      if(process.env.CASE_BENCH_MODEL && kind!==process.env.CASE_BENCH_MODEL) continue;
      for(const trials of (kind==='100-line' ? [10000,100000] : [200,10000])) await benchmark(kind,trials);
    }
  }else await regression();
})().catch(e=>{console.error(e);process.exitCode=1;});
