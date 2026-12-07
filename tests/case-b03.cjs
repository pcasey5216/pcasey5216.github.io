// Run with Playwright on NODE_PATH. CASE_BROWSER selects a local Chromium binary.
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const entry = process.env.CASE_URL || pathToFileURL(resolve(__dirname, "../Cost_Analysis_Simulation_Engine.html")).href;
const fixture = {
  settings: { iterations: 200, seed: 12345, sampling: "MC", corrMode: "GLOBAL", baseYearFY: 2026, outputBasis: "BY" },
  lines: [
    ["extra", "Unrelated", 10, "1.1"],
    ["source", "Kits", 100, "1.2"],
    ["higher", "Equipment", 400, "1.2"],
    ["fee", "Allowance", 0, "1.3"]
  ].map(([id, name, baseCost, wbs]) => ({
    id, name, baseCost, wbs, appn: "3400", dist: "DET", lowPct: 0, highPct: 0,
    baseMode: id === "fee" ? "FORMULA" : "NUMBER", baseExpr: id === "fee" ? "LINE2 * 0.1" : "",
    start: "2025-10-01", end: "2026-09-30"
  }))
};

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CASE_BROWSER || undefined });
  try {
    const page = await browser.newPage();
    page.on("dialog", dialog => dialog.accept());
    await page.goto(entry);
    const click = selector => page.locator(selector).evaluate(element => element.click());
    const load = async (contents, mode = "REPLACE", type = "json") => {
      await page.locator("#packFile").setInputFiles({
        name: "case." + type, mimeType: type === "csv" ? "text/csv" : "application/json",
        buffer: Buffer.from(typeof contents === "string" ? contents : JSON.stringify(contents))
      });
      await page.waitForFunction(() => document.querySelector("#importBackdrop").style.display === "flex");
      await page.locator("#importMode").selectOption(mode);
      await click("#btnImportApply");
      await page.waitForFunction(() => document.querySelector("#importBackdrop").style.display === "none");
    };
    const row = id => '#linesTbody tr[data-id="' + id + '"]';
    const value = async id => {
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const text = await page.locator(row(id) + " .baseEval").textContent();
      return text.includes("=") ? Number(text.replace(/[^0-9.-]/g, "")) : NaN;
    };
    const select = id => click(row(id) + " .rowSelect");
    const model = () => page.evaluate(() => JSON.parse(localStorage.getItem("case_v4_0_state")).lines);
    const runAllowance = async () => {
      await click("#btnRun");
      await page.waitForFunction(() => diag.lastRunOk === true);
      const result = page.locator("#lineTbody tr").filter({ hasText: "Allowance" }).locator("td").nth(2);
      return Number((await result.textContent()).replace(/[^0-9.-]/g, ""));
    };
    await load(fixture);
    assert.equal(await runAllowance(), 10, "initial allowance");
    await select("extra");
    await click("#bulkDel");
    assert.equal(await runAllowance(), 10, "allowance after unrelated bulk deletion");
    await click("#btnUndo");
    assert.equal((await model()).length, 4, "bulk deletion undo");
    assert.equal(await value("fee"), 10);
    await click("#btnRedo");
    assert.equal((await model()).length, 3);
    assert.equal(await value("fee"), 10);
    await click(row("source") + ' [data-act="dup"]');
    assert.equal(await value("fee"), 10, "inserting a duplicate preserves the original reference");
    await click("#btnUndo");
    await select("source");
    await select("fee");
    await click("#bulkDup");
    const doubled = await model();
    const sourceCopy = doubled.find(line => line.name === "Kits (copy)").id;
    const feeCopy = doubled.find(line => line.name === "Allowance (copy)").id;
    const amount = page.locator(row(sourceCopy) + ' [data-k="baseCost"]');
    await amount.evaluate(input => {
      input.value = "300";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click("#step_lines");
    assert.equal(await value("fee"), 10, "original allowance still references original kits");
    assert.equal(await value(feeCopy), 30, "duplicated group references the copied kits");
    await load(fixture);
    await click(row("source") + ' [data-act="del"]');
    assert.ok(Number.isNaN(await value("fee")), "deleting a source leaves a broken reference");
    assert.match(await page.locator("#statusText").textContent(), /Allowance/i);
    await click("#btnRun");
    assert.match(await page.locator("#statusText").textContent(), /source line is missing/i);
    await click("#btnUndo");
    assert.equal(await value("fee"), 10, "undo restores the exact dependency");
    await click(row("fee") + ' [data-act="fxedit"]');
    assert.match(await page.locator("#fxText").inputValue(), /LINE2/);
    await page.locator("#fxText").fill("LINE3 * 0.1");
    await page.waitForFunction(() => !document.querySelector("#fxSave").disabled);
    await click("#fxSave");
    assert.equal(await value("fee"), 40, "new formula binds to the selected source");
    await load(fixture);
    const downloadText = async selector => {
      const pending = page.waitForEvent("download");
      await click(selector);
      const download = await pending;
      return readFile(await download.path(), "utf8");
    };
    await click("#btnPackExport");
    const pack = JSON.parse(await downloadText("#btnPkgExportDownload"));
    await click("#btnPkgExportClose");
    pack.scenario.lines.reverse();
    await load(pack);
    assert.equal(await value("fee"), 10, "package reorder");
    const csvRows = (await downloadText("#btnDlLines")).split(/\r?\n/);
    await load([csvRows[0], ...csvRows.slice(1).reverse()].join("\n"), "REPLACE", "csv");
    assert.equal(await value("fee"), 10, "CSV reorder retains the source ID");
    await load(pack, "APPEND");
    const appended = (await model()).filter(line => line.name === "Kits").at(-1);
    const appendedFee = (await model()).filter(line => line.name === "Allowance").at(-1);
    await click(row(appended.id) + ' [data-act="del"]');
    assert.ok(Number.isNaN(await value(appendedFee.id)), "append remaps dependencies to imported copies");
    assert.equal(await value("fee"), 10, "original graph survives append");
    await load(fixture);
    await load({ settings: fixture.settings, lines: [{ ...fixture.lines[1], id: "new-source", name: "New kits", baseCost: 1000 }] }, "MERGE_WBS");
    assert.equal((await model()).length, 5, "ambiguous WBS imports as new");
    assert.equal(await value("fee"), 10);
    await load({ settings: fixture.settings, lines: [{ ...fixture.lines[1], baseCost: 200 }] }, "MERGE_WBS");
    assert.equal((await model()).length, 5, "exact ID resolves duplicate WBS");
    assert.equal(await value("fee"), 20);
    console.log("PASS B03 stable formula references, deletion, undo/redo, duplication, package and merges");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
