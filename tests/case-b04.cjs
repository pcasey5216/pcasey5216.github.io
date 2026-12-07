// Run with Node and Playwright. CHROME_PATH may point to Chrome or Edge.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname, '../Cost_Analysis_Simulation_Engine.html')).href);
    if (await page.locator('#btnWelcomeSkip').isVisible()) await page.locator('#btnWelcomeSkip').click();
    await page.locator('#btnRun').click();
    await page.waitForFunction(() => diag.lastRunOk === true);
    console.log('Starter', await page.locator('#summaryGrid .v').allTextContents());
    await page.evaluate(() => {
      state.lines = [{
        ...newLine(), name: 'Allowance', baseMode: 'FORMULA', baseExpr: '40',
        dist: 'DET', start: '2025-10-01', end: '2026-09-30'
      }];
      state.vars = [newVar({name: 'DRIVER', value: 10, unit: 'COUNT', dist: 'UNIF', lowPct: -50, highPct: 50})];
      Object.assign(state.settings, {iterations: 10000, seed: 12345, layers: {...state.settings.layers, varUnc: true}});
      render();
    });
    const run = async () => {
      await page.locator('#btnRun').click();
      await page.waitForFunction(() => diag.lastRunOk !== null);
      return page.evaluate(() => ({
        ok: diag.lastRunOk, status: document.querySelector('#statusBox').innerText,
        mean: state.lastSummary.mean, stamp: state.lastMeta.ranAt,
        zeroTrials: lastResultsFull?.totals?.filter(x => x === 0).length
      }));
    };
    const edit = expr => page.evaluate(expr => {
      state.lines[0].baseExpr = expr;
      saveState();
      render();
    }, expr);
    const previous = await run();
    assert.equal(previous.mean, 40);
    for (const expr of ['100 / MAX(0, DRIVER - 7.5)', '(DRIVER - 7.5) ^ 0.5', 'DRIVER - 7.5']) {
      await edit(expr);
      const result = await run();
      console.log(expr, result);
      assert.equal(result.ok, false);
      assert.equal(result.mean, 40);
      assert.equal(result.stamp, previous.stamp);
      for (const detail of [/Allowance/, /2,?501/, /12345/, /DRIVER=/, /trial/i]) assert.match(result.status, detail);
    }
    await edit('DRIVER - DRIVER');
    assert.equal((await run()).mean, 0);
    assert.equal(await page.evaluate(() => diag.lastRunOk), true);
    console.log('PASS: invalid trials reject the run, prior results survive, valid zero succeeds.');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
