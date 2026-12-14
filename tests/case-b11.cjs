// Set CASE_AXE_PATH to axe.min.js or install axe-core alongside Playwright.
const assert = require("node:assert/strict");
const {resolve} = require("node:path");
const {join} = require("node:path");
const {tmpdir} = require("node:os");
const fs = require("node:fs");
const {pathToFileURL} = require("node:url");
const {chromium} = require("playwright");
const axePath = process.env.CASE_AXE_PATH || require.resolve("axe-core/axe.min.js");
const entry = process.env.CASE_URL || pathToFileURL(resolve(__dirname, "../Cost_Analysis_Simulation_Engine.html")).href;
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function main() {
  const browser = await chromium.launch({executablePath: process.env.CASE_BROWSER || undefined});
  const failures = [];
  try {
    const page = await browser.newPage({viewport:{width:1440, height:900}});
    page.setDefaultTimeout(8000);
    const messages = [];
    page.on("pageerror", e=>messages.push(e.message));
    await page.goto(entry);
    // Install the local test library through Playwright, leaving the page policy enforced.
    await page.evaluate(fs.readFileSync(axePath,"utf8"));
    const welcome = page.locator("#btnWelcomeClose");
    if(await welcome.isVisible()) await welcome.click();
    const click = id => page.locator(id).click();
    const scan = async name=>{
      const results = await page.evaluate(async tags=>(await axe.run(document, {
        runOnly:{type:"tag", values:tags}, resultTypes:["violations"]
      })).violations.map(v=>({rule:v.id, nodes:v.nodes.map(n=>n.target.join(" ")).slice(0,15), count:v.nodes.length})), tags);
      console.log(name, JSON.stringify(results));
      if(results.length) failures.push(name);
    };
    await scan("WBS worksheet");
    const ax = await page.context().newCDPSession(page);
    const assertAccessible=async controls=>{
      const tree = (await ax.send("Accessibility.getFullAXTree")).nodes.filter(n=>!n.ignored);
      for(const [role,name] of controls){
        assert.ok(tree.some(n=>n.role.value === role && n.name?.value.includes(name)), role + " " + name);
      }
    };
    await assertAccessible([["tree","Point estimate by WBS"],["combobox","Distribution for"],["tablist","Estimate workspace"]]);
    const branch=page.locator('#branchRows [role="treeitem"][aria-expanded]').first();
    await branch.focus();
    const before=await page.locator("#branchRows > *").count();
    await page.keyboard.press("ArrowLeft");
    assert.ok(await page.locator("#branchRows > *").count()<before);
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.locator("#branchRows > *").count(),before);
    await page.locator("#tab-inputs").focus();
    for(const name of ["fiscal","charts","compare","checks","inputs"]){
      await page.keyboard.press("ArrowRight");
      assert.equal(await page.evaluate(()=>document.activeElement.id),"tab-"+name);
      assert.equal(await page.locator("#tab-"+name).getAttribute("aria-selected"),"true");
      assert.equal(await page.locator('[role="tabpanel"]:visible').count(),1);
    }
    await click("#btnRun");
    await page.waitForFunction(()=>diag.lastRunOk===true);
    await click("#tab-charts");
    await scan("starter results");
    for(const [kind,label] of [["hist","Distribution of total cost"],["fy","Fiscal-year profile"],["rank","Association with total cost"],["cdf","Cumulative probability"]]){
      const choice=page.locator('#plotKind [data-plot="'+kind+'"]');
      await choice.press("Enter");
      assert.equal(await choice.getAttribute("aria-pressed"),"true");
      assert.ok((await page.locator("#plotArea svg").getAttribute("aria-label")).includes(label));
      await assertAccessible([["image",label]]);
    }
    await click("#runTables > summary");
    await scan("run tables and chart data");
    await assertAccessible([["image","Histogram of total cost"]]);
    const histogram = page.locator("#histCanvas-data");
    await histogram.locator("summary").focus();
    await page.keyboard.press("Enter");
    await histogram.locator("tbody tr").first().waitFor({state:"visible"});
    assert.equal(await histogram.locator("tbody tr").count(), 34);
    assert.equal(await histogram.locator("tbody tr td:last-child").evaluateAll(cells=>cells.reduce((s,c)=>s+Number(c.textContent),0)), 10000);
    const cdf = page.locator("#cdfCanvas-data");
    await cdf.locator("summary").focus();
    await page.keyboard.press("Enter");
    await cdf.getByRole("button", {name:"Next"}).focus();
    await page.keyboard.press("Enter");
    assert.equal(await cdf.locator("tbody tr:first-child td:first-child").textContent(), "41");
    await cdf.locator("summary").press("Enter");
    await histogram.locator("summary").press("Enter");
    await click("#tab-inputs");
    await page.locator("#deskColumns").selectOption("all");
    await scan("expanded cost lines");
    const fxButton = page.locator('#linesTbody tr:first-child [data-act="fxedit"]');
    await fxButton.focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(()=>document.activeElement?.id==="fxText");
    assert.equal(await page.locator("#desk-inputs").evaluate(el=>!!el.closest("[inert]")),true);
    await scan("formula editor");
    await page.locator("#fxCancel").focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(()=>document.activeElement.id), "btnFxClose");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await page.evaluate(()=>document.activeElement.id), "fxCancel");
    await page.keyboard.press("Escape");
    assert.ok(await fxButton.evaluate(el=>el===document.activeElement));
    await page.locator("#btnHelp").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(()=>document.activeElement?.id==="helpSearch");
    await scan("help");
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(()=>document.activeElement.id), "btnHelp");
    await page.locator("#btnImport").focus();
    await page.locator("#packFile").setInputFiles({
      name:"case.csv", mimeType:"text/csv", buffer:Buffer.from("Name,WBS,BaseCost\nExample,1,100")
    });
    await page.waitForFunction(()=>document.querySelector("#importBackdrop").style.display==="flex");
    await scan("import preview");
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(()=>document.activeElement.id), "btnImport");
    await page.locator("#btnTour").focus();
    await page.keyboard.press("Enter");
    await page.locator("#btnTourQuick").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(()=>document.activeElement?.id==="tourTitle");
    await scan("quick tour");
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>document.activeElement?.id==="btnTour");
    await click("#tab-charts");
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:900});
      await page.waitForTimeout(150);
      const dimensions = await page.evaluate(()=>({
        width: innerWidth, overall: document.documentElement.scrollWidth,
        panes: ["#desk","#panel-charts","#cardOutputs"].map(id=>Math.round(document.querySelector(id).getBoundingClientRect().right))
      }));
      console.log("reflow", dimensions);
      if(process.env.CASE_OVERFLOW_DETAILS){
        console.log("overhanging controls", await page.evaluate(()=>Array.from(document.querySelectorAll("button, input, select, h2, h3, p, label, textarea, summary")).filter(el=>{
          if(!el.checkVisibility() || el.closest(".tableWrap, table, .menuPanel")) return false;
          const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1;
        }).slice(0,25).map(el=>el.id || el.textContent.trim().slice(0,32))));
      }
      if(dimensions.overall > width+1 || dimensions.panes.some(right=>right > width+1)) failures.push("reflow "+width);
    }
    const profile = fs.mkdtempDisposableSync(join(tmpdir(),"case-browser-zoom-"));
    let zoom;
    try {
      fs.mkdirSync(join(profile.path,"Default"));
      fs.writeFileSync(join(profile.path,"Default","Preferences"), JSON.stringify({
        partition:{default_zoom_level:{x:Math.log(2)/Math.log(1.2)}}
      }));
      zoom = await chromium.launchPersistentContext(profile.path,{
        executablePath:process.env.CASE_BROWSER || undefined, viewport:null, args:["--window-size=1280,900"]
      });
      const zoomed = zoom.pages()[0];
      await zoomed.goto(entry);
      if(await zoomed.locator("#btnWelcomeClose").isVisible()) await zoomed.locator("#btnWelcomeClose").click();
      await zoomed.locator("#btnRun").click();
      await zoomed.waitForFunction(()=>diag.lastRunOk===true);
      const metrics = await zoomed.evaluate(()=>({scale:devicePixelRatio, width:innerWidth, content:document.documentElement.scrollWidth}));
      assert.equal(metrics.scale, 2);
      assert.equal(metrics.content, metrics.width);
      console.log("200% browser zoom", metrics);
    } finally {
      await zoom?.close();
      profile.remove();
    }
    assert.deepEqual(messages, []);
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
