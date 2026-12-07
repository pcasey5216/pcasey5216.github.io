// NODE_PATH points to Playwright. Optional CHROME_PATH and CASE_HTML select the browser/artifact.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function exercise() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      const seed = sessionStorage.getItem('case-b07-next-model');
      if (seed) {
        localStorage.setItem('case_v4_0_state', seed);
        sessionStorage.removeItem('case-b07-next-model');
      }
    });
    await page.goto(pathToFileURL(process.env.CASE_HTML || path.resolve(__dirname, '../Cost_Analysis_Simulation_Engine.html')).href);
    const key = 'case_v4_0_state';
    const run = async () => {
      await page.locator('#btnRun').dispatchEvent('click');
      await page.waitForFunction(() => diag.lastRunOk === true, null, {timeout:120000});
    };
    const read = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    async function openModel(model) {
      for(const field of Object.keys(model)) if(field.startsWith('last')) delete model[field];
      await page.evaluate(st => sessionStorage.setItem('case-b07-next-model', JSON.stringify(st)), model);
      await page.reload();
      await run();
      return read();
    }
    await run();
    const model = await read();
    Object.assign(model.settings, { sampling: 'MC', iterations: 10000, seed: 12345, outputBasis: 'BY', rho: 0 });
    model.wbsTemplateId = '';
    const first = {...model.lines[0], id: 'fixture-one', name: 'Lognormal cost', wbs: '1.1', baseMode: 'NUMBER',
      baseExpr: '', baseCost: 100, dist: 'LOGN', lowPct: -50, highPct: 100, start:'2025-10-01', end:'2026-09-30'};
    model.lines = [first];
    const result = await openModel(model);
    const node = (st, code) => st.lastWbs.stats[st.lastWbs.model.nodes.findIndex(n => n.key === code)];
    if(process.argv.includes('--observe')){
      console.log({ headline:[result.lastSummary.p50, result.lastSummary.p80], leaf:[node(result, '1.1').p50, node(result, '1.1').p80] });
      return;
    }
    for(const metric of ['p10','p50','p80','p90']){
      for(const code of ['TOTAL','1','1.1']) assert.equal(node(result, code)[metric], result.lastSummary[metric]);
    }
    await page.reload();
    assert.match(await page.locator('#wbsNote').textContent(), /All 10,000 trials/);
    const drivingVar = {...model.vars[0], id:'switch-variable', name:'SWITCH', type:'SCALAR', unit:'COUNT',
      basis:'NA', value:0.5, dist:'UNIF', lowPct:-100, highPct:100};
    model.vars = [drivingVar];
    model.lines = [
      {...first, name:'A', wbs:'1.1', baseMode:'FORMULA', baseExpr:'100 * ROUND(SWITCH)', dist:'DET'},
      {...first, id:'fixture-two', name:'B', wbs:'1.2', baseMode:'FORMULA', baseExpr:'100 - 100 * ROUND(SWITCH)', dist:'DET'},
      {...first, id:'fixture-three', name:'Fixed', wbs:'2', baseCost:3, dist:'DET'}
    ];
    Object.assign(model.settings.layers, {varUnc:true, costUnc:false, corr:false});
    const offset = await openModel(model);
    for(const metric of ['min','p10','p50','p80','p90','max']){
      assert.equal(offset.lastSummary[metric], 103, metric);
      assert.equal(node(offset,'1')[metric], 100, metric);
    }
    for(const code of ['1.1','1.2']){
      assert.equal(node(offset,code).p80, 100);
      assert.equal(node(offset,code).p10, 0);
    }
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#btnDlWbs').dispatchEvent('click')]);
    const report = await fs.readFile(await dl.path(), 'utf8');
    assert.match(report, /QuantileMethod,QuantileTrials,RankBound99PctPoints/);
    assert.match(report, /Empirical,10000,0/);
    if(process.argv.includes('--large')){
      Object.assign(model.settings, {iterations:40000});
      Object.assign(model.settings.layers, {varUnc:false, costUnc:true, corr:false});
      model.lines = Array.from({length:110}, (_,i) => ({...first, id:'leaf-'+i, wbs:String(i+1), dist:'UNIF', lowPct:-100, highPct:100}));
      const large = await openModel(model);
      const q = large.lastWbs.quantiles;
      assert.ok(q.size < q.trials && q.size * model.lines.length * 8 <= 32 * 1024 * 1024);
      assert.equal(node(large,'TOTAL').p80, large.lastSummary.p80);
      assert.match(await page.locator('#wbsNote').textContent(), /99% simultaneous rank bound/);
      // Every leaf is uniform on [0,200]. Also compare to the exact full-trial line P80.
      let maxCostDelta = 0;
      for(const line of large.lastLines){
        maxCostDelta = Math.max(maxCostDelta, Math.abs(node(large,line.wbs).p80 - line.p80));
      }
      assert.ok(maxCostDelta < 200 * q.rankBound);
      console.log({trials:q.trials, subgroupTrials:q.size, rankBoundPctPoints:q.rankBound*100, maxCostDelta});
    }
    console.log('PASS WBS empirical percentiles, same-trial offsetting lines, restored labels and report (' + browser.version() + ')');
  } finally { await browser.close(); }
}
exercise().catch(e=>{console.error(e); process.exitCode=1;});
