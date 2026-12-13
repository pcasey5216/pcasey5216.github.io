// Run with Node, Playwright on NODE_PATH and optional CHROME_PATH / CASE_HTML.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function exercise() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true
  });
  try {
    let page = await browser.newPage({ acceptDownloads: true });
    await page.addInitScript(() => {
      const seed = sessionStorage.getItem('case-b02-next-model');
      if (seed) {
        localStorage.setItem('case_v4_0_state', seed);
        sessionStorage.removeItem('case-b02-next-model');
      }
    });
    const html = process.env.CASE_HTML || path.resolve(__dirname, '../Cost_Analysis_Simulation_Engine.html');
    await page.goto(pathToFileURL(html).href);
    const click = selector => page.locator(selector).dispatchEvent('click');
    const run = async () => {
      await click('#btnRun');
      await page.waitForFunction(() => diag.lastRunOk === true, null, {timeout:120000});
    };
    const csv = async (selector = '#btnExport') => {
      const [download] = await Promise.all([page.waitForEvent('download'), click(selector)]);
      return fs.readFile(await download.path(), 'utf8');
    };
    const stateKey = 'case_v4_0_state';
    await run();
    await page.evaluate(key => {
      const st = JSON.parse(localStorage.getItem(key));
      for (const k of Object.keys(st)) if (k.startsWith('last')) delete st[k];
      Object.assign(st.settings, { baseYearFY: 2026, outputBasis: 'TY', seed: 12345, iterations: 10000 });
      st.inflationTables = { '3400': { label: 'Fixture', levels: { FY2026: 1, FY2027: 1.2 } } };
      const makeLine = (name, baseCost, i) => ({
        ...st.lines[0], id: 'fixture-line-' + i, name, wbs: '1.' + i, appn: '3400',
        baseMode: 'NUMBER', baseExpr: '', baseCost, dist: 'DET', inflRule: 'OFF',
        start: '2025-10-01', end: '2027-09-30', phase: 'PARTIAL_FISCAL',
        phasing: { type: 'CUSTOM_FY', fy: { FY2026: 0.5, FY2027: 0.5 } }
      });
      st.lines = ['Owned input', 'Second input', 'Third input', 'Fourth input']
        .map((name, index) => makeLine(name, index === 0 ? 100 : 0, index + 1));
      sessionStorage.setItem('case-b02-next-model', JSON.stringify(st));
    }, stateKey);
    await page.reload();
    await run();
    assert.equal(await page.locator('#statMean .v').innerText(), '$100');
    const clean = await csv();
    await click('#btnAddRow');
    await page.locator('#linesTbody tr').first().locator('[data-k=baseCost]').evaluate(el => {
      el.value = '999'; el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const newName = page.locator('#linesTbody tr').last().locator('[data-k=name]');
    await newName.evaluate(el => {
      el.value = 'UNSIMULATED FIFTH'; el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const edited = await csv();
    const stamp = () => page.locator('#runStamp').textContent();
    const beforeReload = await stamp();
    await page.reload();
    const after = await csv();
    const pe = await page.locator('#statPE .v').textContent();
    const rootFy = await page.locator('#wbsFyTbody tr').first().locator('td').allTextContents();
    if (process.argv.includes('--observe')) {
      console.log({ mixedInputs: edited.includes('UNSIMULATED FIFTH'), editedBaseInPriorRun: edited.includes(',999,'), beforeReload, pe, rootFy });
      return;
    }
    assert.doesNotMatch(edited, /UNSIMULATED FIFTH/);
    assert.equal(edited, clean);
    assert.equal(after, clean);
    assert.match(beforeReload, /edited since run/i);
    await page.waitForFunction(()=>runEvidence.ready);
    assert.match(await stamp(), /edited since run/i);
    assert.doesNotMatch(await stamp(), /summary only/i);
    assert.deepEqual(await page.evaluate(()=>[lastResultsFull.totals.length,lastResultsFull.totals[0],lastResultsFull.totals.at(-1)]),[10000,100,100]);
    assert.equal(pe, '$100');
    assert.equal(await page.locator('#statPEPct .v').textContent(), 'P100');
    assert.deepEqual(rootFy.slice(1).map(s => s.trim()), ['$50', '$50', '$100']);
    for (const key of ['RunID', 'ModelFingerprint', 'EngineVersion', 'MethodVersion', 'Seed,12345', 'Units,USD', 'PointEstimate,100', 'FYSeriesValues', 'InflationIndices']) {
      assert.ok(clean.includes(key), key);
    }
    assert.match(clean, /INSTALLS,FY\d{4},12/);
    const runId = clean.match(/^RunID,(.+)$/m)[1];
    for (const button of ['#btnDlSummary', '#btnDlFY', '#btnDlLineResults', '#btnDlWbs', '#btnDlWbsFy']) {
      assert.ok((await csv(button)).includes('RunID,' + runId), button);
    }
    await run();
    const successor = await csv();
    assert.match(successor, /UNSIMULATED FIFTH/);
    assert.match(successor, /,999,/);
    assert.notEqual(successor.match(/^RunID,(.+)$/m)[1], runId);
    assert.doesNotMatch(await stamp(), /edited since run|summary only/i);
    const legacyFixture = await page.evaluate(key => {
      const st = JSON.parse(localStorage.getItem(key));
      for (const k of ['inputs','runId','seed','engineVersion','methodVersion','modelFingerprint']) delete st.lastMeta[k];
      delete st.lastWbs.byFy;
      return JSON.stringify(st);
    }, stateKey);
    // A clean profile reproduces opening an actual historical installation and
    // prevents pending autosave work in the edited model from replacing the fixture.
    await page.close();
    page = await browser.newPage({acceptDownloads:true});
    await page.addInitScript(({key,data})=>localStorage.setItem(key,data),{key:stateKey,data:legacyFixture});
    await page.goto(pathToFileURL(html).href);
    assert.match(await stamp(), /legacy run.*summary only.*input snapshot unavailable/i);
    const legacy = await csv();
    assert.match(legacy, /Unavailable for this historical run/);
    assert.doesNotMatch(legacy, /LineInputs|WBS Rollup by FY \(Mean\)/);
    await run();
    assert.match(await page.locator('#compareNote').textContent(),/Prior P80.*Analytical methods changed/);
    const history=await page.evaluate(()=>state.lastMeta.priorMethodComparison);
    assert.equal(history.priorP80,JSON.parse(legacyFixture).lastSummary.p80);
    assert.equal(history.sameInputs,false);
    console.log('PASS run ownership, stale edits, series, seed, exact WBS/FY, restored PE, rerun (' + browser.version() + ')');
  } finally {
    await browser.close();
  }
}
exercise().catch(error => { console.error(error); process.exitCode = 1; });
