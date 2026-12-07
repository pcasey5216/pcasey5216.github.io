// NODE_PATH may point to an existing Playwright installation.
// CHROME_PATH may specify an installed Chromium browser.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const url = process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname, '../Cost_Analysis_Simulation_Engine.html')).href;
const model = {
  wbsTemplateId: '', settings: {
    iterations: 200, seed: 0, sampling: 'MC', corrMode: 'GLOBAL', rho: 0, rhoA: 0, rhoB: 0, rhoC: 0,
    baseYearFY: 2026, outputBasis: 'TY', corrRationale: 'Independent inspection', distPreview: false,
    layers: { varUnc: false, costUnc: true, corr: false, scheduleUnc: false, riskReg: false }
  },
  inflationTables: { '3400': { label: 'Fixture indices', levels: { FY2026: 1, FY2027: 1.2 } } },
  vars: [{ id: 'annual-units', name: 'UNITS', type: 'FY_SERIES', unit: 'COUNT', basis: 'NA', dist: 'DET', series: { FY2027: 10, FY2028: 0 }, notes: 'ten units' }],
  lines: [{ id: 'fixture-line', name: 'Installation', wbs: '1.1', appn: '3400', baseCost: 100, baseMode: 'FORMULA', baseExpr: 'UNITS_FY2027 * 10',
    dist: 'DET', lowPct: 0, highPct: 0, start: '2026-10-01', end: '2027-09-30', phase: 'PARTIAL_FISCAL', rampPct: 0, skew: 0,
    phasing: { type: 'FLAT', start: '2026-10-01', end: '2027-09-30', fy: {}, rampPct: 0, skew: 0 }, corrGroup: '', inflRule: 'OFF' }]
};
const click = (p, id) => p.locator(id).evaluate(el => el.click());
const untilStatus = (p, text) => p.waitForFunction(t => document.querySelector('#statusBox').textContent.includes(t), text);
const file = (obj) => ({ name: 'fixture.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(obj)) });
const autosave = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('case_v4_0_state')));
async function fresh(browser) {
  const context = await browser.newContext({offline: url.startsWith('file:')});
  const p = await context.newPage();
  p.setDefaultTimeout(7000);
  await p.goto(url);
  await p.waitForFunction(() => document.querySelectorAll('#linesTbody tr').length > 0);
  return p;
}
async function importModel(p, obj) {
  await p.locator('#packFile').setInputFiles(file(obj));
  await p.locator('#btnImportApply').waitFor({state:'visible'});
  assert.equal(await p.locator('#btnImportApply').isEnabled(), true, await p.locator('#importSummaryBody').innerText());
  await click(p, '#btnImportApply');
  await untilStatus(p, 'Import applied');
}
async function run(p, n) {
  await click(p, '#btnRun');
  await p.waitForFunction(() => /^\$/.test(document.querySelector('#statMean .v').textContent.trim()));
  const mean = await p.locator('#statMean .v').innerText();
  assert.equal(Number(mean.replace(/[^\d.-]/g,'')), n, 'displayed run mean');
}
async function download(p, id) {
  const [d] = await Promise.all([p.waitForEvent('download'), click(p,id)]);
  return JSON.parse(await fs.readFile(await d.path(), 'utf8'));
}
function checkModel(actual) {
  assert.equal(actual.lines[0].id, model.lines[0].id);
  assert.equal(actual.lines[0].inflRule, 'OFF');
  assert.equal(actual.lines[0].baseExpr, model.lines[0].baseExpr);
  assert.deepEqual(actual.lines[0].phasing, model.lines[0].phasing);
  assert.deepEqual(actual.settings.layers, model.settings.layers);
  assert.equal(actual.settings.corrRationale, model.settings.corrRationale);
  assert.equal(actual.settings.seed, 0);
  assert.equal(actual.vars[0].id, model.vars[0].id);
  assert.deepEqual(actual.vars[0].series, model.vars[0].series);
  assert.deepEqual(actual.inflationTables['3400'], model.inflationTables['3400']);
}
async function main() {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH, channel: process.env.CHROME_PATH ? undefined : 'chrome'});
  try {
    const p = await fresh(browser);
    await importModel(p, model);
    await run(p,100);
    p.once('dialog', d => d.accept('Installation fixture'));
    await click(p,'#btnScenarioSaveAs');
    await untilStatus(p,'Scenario created');
    await click(p,'#btnScenarioSave');
    await untilStatus(p,'Scenario saved');
    const inflRule = p.locator('#linesTbody select[data-k="inflRule"]').first();
    await inflRule.selectOption('DEFAULT', {force:true});
    await run(p,120);
    await click(p,'#btnScenarioLoad');
    await run(p,100);
    checkModel(await autosave(p));
    await p.reload();
    await run(p,100);
    checkModel(await autosave(p));

    const named = await download(p,'#btnScenarioExport');
    checkModel(named.payload);
    await click(p,'#btnPackExport');
    await p.locator('#pkgNotes').fill('Index levels from fictional worksheet, 2026.');
    const pkg = await download(p,'#btnPkgExportDownload');
    checkModel(pkg.scenario);
    const q = await fresh(browser);
    await importModel(q,pkg);
    checkModel(await autosave(q));
    assert.equal((await autosave(q)).provenance.notes, pkg.notes);
    const partial = { ...pkg, scenario:{ lines:pkg.scenario.lines }, includes:{wbsSelection:false} };
    await importModel(q, partial);
    checkModel(await autosave(q));
    await run(q,100);
    await q.locator('#scenarioFile').setInputFiles(file(named));
    await untilStatus(q,'Scenario(s) added');
    await click(q,'#btnScenarioLoad');
    await run(q,100);
    checkModel(await autosave(q));

    const review = await download(q,'#btnReviewPackExport');
    assert.equal(review.scenarios.length,3);
    await q.locator('#packFile').setInputFiles(file(review));
    await untilStatus(q,'Review pack imported');
    assert.equal((await autosave(q)).lines.length,18);
    await q.locator('#packFile').setInputFiles(file({...review,scenarios:[{...named,id:'review-fixture'}]}));
    await untilStatus(q,'Baseline loaded');
    await q.waitForFunction(() => document.querySelectorAll('#linesTbody tr').length === 1);
    await run(q,100);
    checkModel(await autosave(q));

    const saved = await q.evaluate(() => localStorage.getItem('case_v4_0_scenarios'));
    await q.locator('#scenarioFile').setInputFiles(file({name:'broken',payload:{}}));
    await untilStatus(q,'Import failed');
    assert.equal(await q.evaluate(() => localStorage.getItem('case_v4_0_scenarios')),saved);
    for(const bad of [{...pkg,schemaVersion:999}, {...pkg,scenario:{lines:[{}]}}, {...pkg,scenario:{lines:[],vars:null}}]){
      await q.locator('#packFile').setInputFiles(file(bad));
      await q.locator('#btnImportApply').waitFor({state:'visible'});
      assert.equal(await q.locator('#btnImportApply').isDisabled(),true);
      await click(q,'#btnImportClose');
      checkModel(await autosave(q));
    }
    await q.evaluate(() => { Storage.prototype.setItem = function(){ throw new DOMException('Quota exceeded','QuotaExceededError'); }; });
    await click(q,'#btnScenarioSave');
    await untilStatus(q,'save failed');
    const recovery = await download(q,'#btnStorageRecovery');
    checkModel(recovery.scenario);
    const e = await fresh(browser);
    await importModel(e,{...model, lines:[],vars:[],inflationTables:{}});
    await e.reload();
    const empty = await autosave(e);
    assert.deepEqual(empty.lines,[]);
    assert.deepEqual(empty.vars,[]);
    assert.deepEqual(empty.inflationTables,{});
    console.log('B01 PASS', browser.version(), url, 'TY 100 / 120 / 100, full and partial model exchange, review pack, failed save, empty collections');
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
