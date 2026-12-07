const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const path = require('node:path');

async function main() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH, headless:true});
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname, '../Cost_Analysis_Simulation_Engine.html')).href);
    const data = await page.evaluate(() => {
      const rng = mulberry32(12345);
      const line = {...buildSelfTestState().lines[1], dist:'PERT', baseMode:'NUMBER', baseCost:100, lowPct:-20, highPct:80};
      const variable = {...line, value:100};
      const n = 200000;
      let sum = 0;
      for(let i=0; i<n; i++) sum += sampleCost(line, rng(), rng);
      const ps = [0.001, 0.1, 0.25, 0.5, 0.8, 0.9, 0.999];
      const qs = ps.map(p=>sampleCost(line, p, rng));
      const v80 = sampleVarValue(variable, ()=>0.8);
      const st = buildSelfTestState();
      st.lines = [line, {...line, id:'second'}];
      Object.assign(st.settings, {iterations:10000, seed:12345, sampling:'MC', rho:0, layers:{costUnc:true, corr:true}});
      const run = () => simulate(st, st.settings.layers);
      const low = run().summary;
      st.settings.rho = 0.9;
      const high = run().summary;
      const replay = run().summary;
      // With mode at the minimum the scaled law is Beta(1,5), with CDF 1 - (1-x)^5.
      st.lines = [{...line, lowPct:0, highPct:100}];
      Object.assign(st.settings, {iterations:1000, sampling:'LHS', rho:0});
      const lhs = run().totals.map(cost => Math.floor(1000 * (1 - (1 - (cost-100)/100)**5)));
      const canvas = document.createElement('canvas');
      drawDistPreview(canvas,line);
      return {mean:sum/n, qs, v80, low, high, replay, strata:new Set(lhs).size,
        ends:[sampleCost(line,0,rng),sampleCost(line,1,rng),sampleCost({...line,lowPct:0,highPct:0},0.8,rng)],
        selfTestSnapshot:simulate(buildSelfTestState(),SELFTEST_EXPECTED.layers).summary};
    });
    console.log(JSON.stringify(data));
    // Independent 128-point Gauss-Legendre integration of the Beta(1.8,4.2) density,
    // t=x*s^4 on [0,1], followed by 60 bisections. SD from the exact beta variance.
    const expected = [80.6313974167847,88.9902130459241,96.3431497522273,107.6672259392517,125.02586138157436,134.53340504335824,165.75515687389174];
    data.qs.forEach((x,i)=>assert.ok(Math.abs(x-expected[i])<1e-7));
    assert.ok(Math.abs(data.v80-expected[4])<1e-7);
    assert.ok(Math.abs(data.mean-110)<4*Math.sqrt(10000*1.8*4.2/(36*7*200000)));
    assert.ok(data.high.stdev > data.low.stdev*1.25);
    assert.ok(data.high.p80 > data.low.p80);
    assert.deepEqual(data.replay, data.high);
    assert.equal(data.strata,1000);
    assert.deepEqual(data.ends,[80,180,100]);
    console.log('PASS: PERT quantiles, analytic moments, replay, dependence, endpoints and LHS.');
  } finally { await browser.close(); }
}
main().catch(error=>{ console.error(error); process.exitCode=1; });
