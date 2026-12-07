const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
async function main(){
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href);
    await page.evaluate(()=>{
      const line = {...buildSelfTestState().lines[1], id:'fit', baseCost:100, lowPct:-20, highPct:80, dist:'LOGN'};
      state.lines = [line];
      state.settings.iterations = 10000;
      render();
    });
    const selector = page.locator('#linesTbody select[data-k=dist]');
    await selector.selectOption('LOGN_Q',{force:true});
    assert.match(await page.locator('#linesTbody .fitMedian').textContent(), /120/);
    const values = await page.evaluate(()=>{
      const l = state.lines[0];
      const quantiles = (overrides) => [0.1,0.5,0.9].map(u=>sampleCost({...l,...overrides},u,()=>0.3));
      return {
        fit:quantiles({}), symmetric:quantiles({lowPct:-50,highPct:100}), legacy:quantiles({dist:'LOGN'}),
        zero:quantiles({lowPct:0,highPct:0}), normal:quantiles({dist:'NORM',lowPct:0,highPct:0}),
        censored:sampleCost({...l,dist:'NORM',lowPct:-500,highPct:500},0.001,()=>0.3),
        varMedian:sampleVarValue({...l,value:100},()=>0.5), pe:simulate(state,state.settings.layers).summary.pe,
        invalid:validateLine({...l,lowPct:-100}).errors, transfer:distFromAny(l.dist)
      };
    });
    for(const [name,expected] of Object.entries({fit:[80,120,180],symmetric:[50,100,200],legacy:[100/1.5,100,150],zero:[100,100,100],normal:[100,100,100]})){
      values[name].forEach((n,i)=>assert.ok(Math.abs(n-expected[i])<1e-5,name));
    }
    assert.equal(values.pe,100);
    assert.ok(Math.abs(values.varMedian-120)<1e-10);
    assert.equal(values.censored,0);
    assert.ok(values.invalid.length);
    assert.equal(values.transfer,'LOGN_Q');
    console.log('PASS: P10/median/P90 80/120/180, independent $100 PE, legacy median, zero spread, input diagnostics.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
