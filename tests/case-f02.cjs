// Run with Playwright on NODE_PATH and CASE_BROWSER set to a Chromium binary.
const assert = require("node:assert/strict");
const {readFile} = require("node:fs/promises");
const {resolve} = require("node:path");
const {pathToFileURL} = require("node:url");
const {chromium} = require("playwright");
const entry = process.env.CASE_URL || pathToFileURL(resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CASE_BROWSER || undefined});
  try{
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", e=>errors.push(e.message));
    page.on("dialog", dialog=>dialog.accept());
    await page.goto(entry);
    if(await page.locator("#btnWelcomeClose").isVisible()) await page.locator("#btnWelcomeClose").click();
    const click = selector=>page.locator(selector).click();
    const info = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem("case_v4_0_state")));
    const activeTab=async id=>{
      assert.equal(await page.locator("#tab-"+id).getAttribute("aria-selected"),"true");
      assert.equal(await page.locator('#desk [role=tabpanel]:visible').count(),1);
      assert.ok(await page.locator("#panel-"+id).isVisible());
    };
    assert.equal(await page.locator("#desk [role=tablist] [role=tab]").count(),5);
    await activeTab("inputs");
    await click("#deskScenario");
    await click("#btnExampleLoadLcc");
    await click("#btnExampleClose");
    assert.match(await page.locator("#workspaceName").textContent(),/RAVENSHIELD.*Baseline/i);
    assert.match(await page.locator("#workspaceBasis").textContent(),/dollars.*FY/i);
    assert.equal((await info()).lines.length,18);

    // Selecting a different saved scenario must not rename the active estimate.
    const name = await page.locator("#workspaceName").textContent();
    const option = await page.locator("#scenarioSelect option").evaluateAll(options=>options.find(o=>/Conservative/i.test(o.text))?.value);
    await page.locator("#scenarioSelect").selectOption(option);
    assert.equal(await page.locator("#workspaceName").textContent(), name);
    await click('[data-drawer="varsCard"]');
    const rate = page.locator("#varsTbody tr").filter({has:page.locator('input[data-k=name][value=LABOR_RATE]')}).locator('input[data-k=value]');
    const oldRate = Number(await rate.inputValue());
    await rate.fill(String(oldRate+10));
    await rate.press("Tab");
    assert.equal((await info()).vars.find(v=>v.name==="LABOR_RATE").value,oldRate+10);
    await click('.desk-tools [data-drawer="settingsDesk"]');
    await page.locator("#inIterations").fill("200");
    await page.locator("#inIterations").press("Tab");
    await click("#btnRun");
    await page.waitForFunction(()=>/^Run /.test(document.querySelector("#runStamp").textContent));
    await click("#tab-charts");
    await activeTab("charts");
    await click("#inBudget");
    assert.equal(await page.evaluate(()=>document.activeElement.id), "inBudget");
    await page.locator("#inBudget").fill("999999999999");
    await page.locator("#inBudget").press("Tab");
    assert.match(await page.locator("#budgetStatus").textContent(),/100(?:\.0+)?%/);
    const download = page.waitForEvent("download");
    await click("#btnExport");
    const csv = await readFile(await (await download).path(),"utf8");
    const state = await info();
    assert.ok(csv.includes(state.lastMeta.runId));
    assert.ok(csv.includes("LABOR_RATE"));

    await click("#tab-inputs");
    await click('[data-drawer="varsCard"]');
    await rate.fill(String(oldRate+20));
    await rate.press("Tab");
    assert.match(await page.locator("#runStamp").textContent(),/Edited since run/);
    await page.reload();
    assert.equal(await page.locator("#workspaceName").textContent(), name);
    assert.match(await page.locator("#runStamp").textContent(),/Edited since run/);
    await click("#workspaceHealth");
    await activeTab("checks");
    assert.match(await page.locator("#desk-checks").innerText(),/Reconciliation/);
    await click("#tab-inputs");
    await click("#btnAddRow");
    assert.equal((await info()).lines.length,19);
    await click("#btnUndo");
    assert.equal((await info()).lines.length,18);
    assert.deepEqual(errors,[]);
    console.log("PASS F02 RAVENSHIELD edit, budget 100%, matching run export, stale status, active name, navigation, undo");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
