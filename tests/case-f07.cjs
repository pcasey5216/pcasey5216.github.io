// Offline UI acceptance. NODE_PATH may point to Playwright. Set CHROME_PATH for installed Chromium.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const entry = pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href;
const click = (p,s) => p.locator(s).evaluate(el=>el.click());
const change = (p,s,v) => p.locator(s).evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('change',{bubbles:true}));},v);
const load = async(p,model)=>{
  await p.locator('#packFile').setInputFiles({name:'risk.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))});
  await p.locator('#btnImportApply').waitFor({state:'visible'});
  await click(p,'#btnImportApply');
  await p.locator('#btnImportApply').waitFor({state:'hidden'});
};
const run = async(p)=>{
  await click(p,'#btnRun');
  await p.waitForFunction(()=>diag.lastRunOk !== null);
  const out=await p.evaluate(()=>({ok:diag.lastRunOk, status:document.querySelector('#statusBox').innerText, money:state.lastSummary,
    fy:state.lastFy, events:state.lastMeta?.riskOutcomes, lines:state.lastLines, id:state.lastMeta?.runId, amounts:[...new Set(lastResultsFull?.totals || [])]}));
  assert.ok(out.ok,out.status);
  return out;
};
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
  try{
    const p=await b.newPage({offline:true});
    await p.goto(entry);
    const model={
      settings:{baseYearFY:2026,outputBasis:'BY',iterations:10000, sampling:'MC',seed:12345},
      lines:[{id:'ordinary',name:'Base',wbs:'9',dist:'DET',baseMode:'NUMBER',baseCost:0,appn:'3400',start:'2025-10-01',end:'2026-09-30'}],
      vars:[],inflationTables:{'3400':{label:'Fixture',levels:{FY2026:1,FY2027:1.2}}}
    };
    await load(p,model);
    await click(p,'#riskRegisterCard summary');
    // Stable event ID selects a reproducible independent risk RNG stream.
    await p.evaluate(()=>{
      const original=crypto.randomUUID.bind(crypto);
      crypto.randomUUID=()=>{crypto.randomUUID=original; return 'fixture-risk-f07';};
    });
    await click(p,'#btnAddRisk');
    await click(p,'#riskEnabled');
    const field = (k, inSelector='')=>'#riskEvents '+inSelector+' [data-risk-field="'+k+'"]';
    const c = (k,v)=>change(p,field(k),v);
    const assumption = (mode,k,v)=>change(p,field(k,'[data-risk-case="'+mode+'"]'),v);
    const allocation = (i,k,v)=>change(p,field(k,'[data-risk-allocation="'+i+'"]'),v);
    await c('name','Parts rework'); await c('mitigation','Inspect first article'); await c('overlap','Excludes base rework allowance');
    await assumption('untreated','probability',0.25); await assumption('untreated','low',400); await assumption('untreated','high',400);
    await assumption('mitigated','probability',0.1); await assumption('mitigated','low',200); await assumption('mitigated','high',200);
    await allocation(0,'wbs','1.1'); await allocation(0,'percent',60);
    await click(p,'[data-risk-action=addAllocation]');
    await allocation(1,'wbs','2.1'); await allocation(1,'fy',2027); await allocation(1,'percent',40);
    const quarter=await run(p);
    assert.deepEqual(quarter.amounts,[0,400]);
    assert.equal(quarter.money.pe,100);
    const comparison=await p.evaluate(()=>{
      const d=deterministicComparison(state);
      return {total:d.total,fy:[...d.fy.values()]};
    });
    assert.deepEqual(comparison,{total:100,fy:[60,40]});
    await p.locator('[data-result-trace]').filter({hasText:'Parts rework'}).first().evaluate(el=>el.click());
    assert.match(await p.locator('#traceContext').textContent(),/Captured event allocation/);
    assert.match(await p.locator('#traceValue').textContent(),/Expected allocation \$60 BY/);
    assert.match(await p.locator('#traceFields').textContent(),/Inspect first article/);
    await p.locator('#traceClose').evaluate(el=>el.click());
    const realized=quarter.events[0].occurrences;
    assert.ok(Math.abs(realized-2500)<4*Math.sqrt(10000*0.25*0.75));
    assert.ok(Math.abs(quarter.money.mean-realized*400/10000)<1e-8);
    assert.ok(Math.abs(quarter.fy.mean[0]-realized*240/10000)<1e-8);
    assert.ok(Math.abs(quarter.fy.mean[1]-realized*160/10000)<1e-8);
    await allocation(1,'percent',55); await click(p,'#btnRun');
    assert.match(await p.locator('#statusText').textContent(),/total 115%/i);
    assert.equal(await p.evaluate(()=>state.lastMeta.runId),quarter.id);
    await allocation(1,'percent',40);
    const dl=async(selector)=>{
      const [f]=await Promise.all([p.waitForEvent('download'),click(p,selector)]);
      return fs.readFile(await f.path(),'utf8');
    };
    const report=await dl('#btnExport');
    assert.match(report,/DiscreteRiskEvents/); assert.match(report,/Inspect first article/); assert.match(report,/RiskAllocations/);
    await click(p,'#btnPackExport');
    const pkg=JSON.parse(await dl('#btnPkgExportDownload'));
    const fresh=await b.newPage({offline:true}); await fresh.goto(entry); await load(fresh,pkg);
    const replay=await run(fresh);
    assert.deepEqual(replay.events, quarter.events); assert.deepEqual(replay.money,quarter.money);
    await fresh.close();
    await c('activeCase','mitigated'); const mitigated=await run(p);
    assert.deepEqual(mitigated.amounts,[0,200]); assert.equal(mitigated.money.pe,20);
    assert.ok(mitigated.events[0].occurrences <= realized);
    await assumption('mitigated','probability',0); assert.deepEqual((await run(p)).amounts,[0]);
    await c('activeCase','untreated'); await assumption('untreated','probability',1);
    const certain=await run(p); assert.deepEqual(certain.amounts,[400]); assert.deepEqual(certain.fy.mean,[240,160]);
    await change(p,'#inOutputBasis','TY');
    const ty=await run(p); assert.deepEqual(ty.amounts,[432]); assert.deepEqual(ty.fy.mean,[240,192]);
    await assumption('untreated','low',200); await assumption('untreated','high',600);
    const bounded=await run(p); assert.ok(bounded.money.min>=216 && bounded.money.max<=648 && bounded.money.stdev>0);
    await click(p,'#riskEnabled'); assert.deepEqual((await run(p)).amounts,[0]);
    console.log('PASS discrete event occurrence, independent replay, allocation, mitigation, validation, TY and exchange', b.version(), {realized,mean:quarter.money.mean});
  }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
