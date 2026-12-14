// Fresh one-file distribution, tested over loopback and offline. Uses no public endpoints.
const {chromium} = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const {entry, writeDemo, assertDemoPath, demoHtml} = require('../case-src/demo.cjs');
const {responseHeaders} = require('../case-src/policy.cjs');
const root = path.resolve(__dirname, '..');

async function run() {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'case-demo-'));
  const dir = path.join(tmp, 'training');
  const normal = path.join(tmp, 'portfolio.html');
  const ref = 'case-reference-example/Working-estimate-example.case.json';
  const mistakes = [];
  let browser, server, file;
  try {
    assert.throws(() => assertDemoPath(), /demo.cjs/);
    assert.throws(() => assertDemoPath(path.join(root, entry)), /outside/);
    assert.throws(() => assertDemoPath(normal), /demo.cjs/);
    file = writeDemo(dir);
    assert.deepEqual(await fs.readdir(dir), [entry]);
    assert.throws(() => writeDemo(dir), /EEXIST/);
    assert.throws(() => assertDemoPath(file), /already exists/);
    execFileSync(process.execPath, [path.join(root, 'case-src/build.cjs'), normal]);
    const [standalone, standard, reference] = await Promise.all([
      fs.readFile(file, 'utf8'), fs.readFile(normal, 'utf8'), fs.readFile(path.join(root, ref))
    ]);
    assert.throws(() => demoHtml(standard + ref), /remains/);
    assert.doesNotMatch(standalone, /case-reference-example|referencePreview|Example-POST|Estimate-reconciliation|Working-estimate-example|ACE\d{4,}/i);
    assert.match(standalone, /connect-src 'none'/);
    assert.doesNotMatch(standalone, /rel="canonical"|pcasey5216\.github\.io\/Cost_Analysis_Simulation_Engine/i);
    assert.match(standard, /rel="canonical"/);
    assert.match(standard, /connect-src 'self'/);
    let demo = false;
    server = http.createServer((req, res) => {
      const item = req.url.slice(1);
      if (item === entry) {
        const html = demo ? standalone : standard;
        return res.writeHead(200, {...responseHeaders(html), 'Content-Type':'text/html;charset=utf-8'}).end(html);
      }
      if (!demo && item === ref) return res.writeHead(200, {'Content-Type':'application/json'}).end(reference);
      if (item === 'favicon.ico') return res.writeHead(204).end();
      mistakes.push('Unexpected request for ' + item);
      res.writeHead(404).end();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const hosted = 'http://127.0.0.1:' + server.address().port + '/' + entry;
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH || process.env.CASE_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const exercise = async offline => {
      const c = await browser.newContext({offline, reducedMotion:'reduce', viewport:{width:offline ? 390 : 1440,height:900}});
      const p = await c.newPage();
      p.setDefaultTimeout(12000);
      p.on('pageerror', e => mistakes.push(e.message));
      p.on('console', m => { if (m.type() === 'error') mistakes.push(m.text()); });
      await c.route(/^https?:/, route => {
        const url = route.request().url();
        if (!offline && url.startsWith(new URL(hosted).origin + '/')) return route.continue();
        mistakes.push('Unexpected network access: ' + url);
        return route.abort();
      });
      const click = sel => p.locator(sel).click();
      const estimate = async () => {
        const last = await p.evaluate(() => state.lastMeta?.runId);
        await click('#btnRun');
        await p.waitForFunction(id => diag.lastRunOk && state.lastMeta?.runId !== id, last, {timeout:45000});
      };
      const saved = () => p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([key]) => !key.startsWith('demo:'))));
      let before, pin;
      if (!offline) {
        // Use the actual portfolio workflow and the same origin and pathname for both builds.
        await p.goto(hosted);
        await click('#deskExamples');
        await click('#referencePreview');
        await click('#btnImportApply');
        await p.waitForFunction(() => state.lines.length === 71);
        await estimate();
        await click('#tab-compare');
        await click('#comparePinRun');
        await p.getByRole('button',{name:'Unpin',exact:true}).waitFor();
        pin = await p.inputValue('#compareBaselineSource');
        // Seed older aliases after capturing the current model. They must survive a demo reset too.
        await p.evaluate(() => {
          localStorage.setItem('costtool_v1_0_state',localStorage['case_v4_0_state']);
          localStorage.setItem('costtool_v1_scenarios',localStorage['case_v4_0_scenarios']);
        });
        before = await saved();
        assert.ok(before.case_v4_0_state);
        demo = true;
      }
      await p.goto(offline ? pathToFileURL(file).href : hosted);
      await p.waitForFunction(() => runEvidence.ready);
      assert.match(await p.title(), /Training demo/);
      assert.equal(await p.locator('#caseReference,#referencePreview,#referenceReports').count(), 0);
      assert.equal(await p.evaluate(() => !!runEvidence.pin || state.lines.length === 71), false);
      await click('#deskExamples');
      assert.equal(await p.evaluate(() => document.activeElement.id), 'btnExampleLoadLcc');
      assert.match(await p.locator('#scenarioCard').innerText(), /demo keeps its saves separate/);
      await click('#btnExampleLoadLcc');
      await click('#btnExampleClose');
      await estimate();
      await p.fill('#inBudget', '200M');
      assert.match(await p.locator('#budgetTitle').innerText(), /52\.99%/);
      const [dl] = await Promise.all([p.waitForEvent('download'), click('#decisionDownload')]);
      const report = await fs.readFile(await dl.path(),'utf8');
      assert.match(report, /RAVENSHIELD/i);
      assert.doesNotMatch(report, /case-reference-example|ACE\d{4,}/i);
      await click('#tab-compare');
      await click('#comparePinRun');
      await p.getByRole('button',{name:'Unpin',exact:true}).waitFor();
      const demoPin = await p.inputValue('#compareBaselineSource');
      await p.reload();
      await p.waitForFunction(() => runEvidence.ready);
      assert.equal(await p.evaluate(() => state.lines.length), 18);
      assert.ok(await p.evaluate(() => !!localStorage['demo:case_v4_0_state']));
      assert.equal(await p.evaluate(() => runEvidence.pin?.meta.runId),demoPin);
      if (!offline) {
        assert.deepEqual(await saved(), before);
        await click('#tab-checks');
        for(const sel of ['#desk-developer','#diagCard']){
          if(!await p.locator(sel).evaluate(n => n.open)) await click(sel+'>summary');
        }
        p.once('dialog',d => d.accept());
        await Promise.all([p.waitForEvent('load'), click('#btnDiagReset')]);
        await p.waitForFunction(() => runEvidence.ready);
        assert.equal(await p.evaluate(() => runEvidence.pin),null);
        assert.equal(await p.evaluate(() => state.lines.length),3);
        assert.deepEqual(await saved(), before);
        demo = false;
        await p.reload();
        await p.waitForFunction(() => runEvidence.ready);
        assert.equal(await p.evaluate(() => state.lines.length), 71);
        await click('#tab-compare');
        assert.equal(await p.inputValue('#compareBaselineSource'), pin);
      }
      await c.close();
    };
    await exercise(false);
    await exercise(true);
    assert.deepEqual(mistakes, []);
    console.log('PASS one-file demo, offline and HTTP, fictional estimate and report, demo reset preserved portfolio model, legacy saves and pin', browser.version());
  } finally {
    await browser?.close();
    server?.close();
    for (const f of [file,normal]) if (f) await fs.unlink(f).catch(() => {});
    for (const d of [dir,tmp]) await fs.rmdir(d).catch(() => {});
  }
}
run().catch(e => {console.error(e.message.slice(0,1300),e.stack?.split('\n').slice(-3));process.exitCode=1;});
