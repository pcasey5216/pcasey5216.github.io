// Requires Playwright and axe-core. CASE_SURFACES can select individual component checks.
const assert = require("node:assert/strict");
const {readFile} = require("node:fs/promises");
const {resolve} = require("node:path");
const {pathToFileURL} = require("node:url");
const {chromium, firefox} = require("playwright");
const entry = process.env.CASE_URL || pathToFileURL(resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;
const axePath = process.env.CASE_AXE_PATH || require.resolve("axe-core/axe.min.js");
const selected = (process.env.CASE_SURFACES || "inspector,risk,schedule,comparison,funding,fiscal,checks,run-pair").split(",");

(async()=>{
  const launcher = process.env.CASE_ENGINE === "firefox" ? firefox : chromium;
  const browser = await launcher.launch({executablePath:process.env.CASE_BROWSER || undefined});
  const issues = [];
  try{
    for(const surface of selected){
      const page = await browser.newPage({viewport:{width:1280,height:900},reducedMotion:"reduce"});
      if(entry.startsWith("file:")) await page.context().setOffline(true);
      page.setDefaultTimeout(20000);
      page.on("pageerror", e=>issues.push([surface,e.message]));
      await page.goto(entry);
      if(await page.locator("#btnWelcomeClose").isVisible()) await page.locator("#btnWelcomeClose").click();
      const enter = async selector=>{
        const el = page.locator(selector);
        await el.focus(); await page.keyboard.press("Enter");
      };
      const check = async(view, name, container)=>{
        // Layout transitions and Firefox scroll anchoring can still be moving the
        // controls directly after a jump or resize. Measure settled targets.
        await view.evaluate(async()=>{
          let last = "", stable = 0;
          const started = performance.now();
          while(stable < 4 && performance.now()-started < 1800){
            await new Promise(resolve=>requestAnimationFrame(resolve));
            const current = [innerWidth, innerHeight, scrollX, scrollY, document.documentElement.scrollHeight].join(",");
            stable = current === last ? stable+1 : 0; last = current;
          }
        });
        if(!await view.evaluate(()=>!!window.axe)) await view.evaluate(await readFile(axePath,"utf8"));
        const results = await view.evaluate(async()=> (await axe.run(document,{
          runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]},
          resultTypes:["violations"]
        })).violations.map(v=>({rule:v.id,nodes:v.nodes.map(n=>({target:n.target,detail:n.failureSummary}))})));
        if(results.length) issues.push([name,results]);
        const viewport = await view.evaluate(selector=>{
          const root = selector ? document.querySelector(selector) : document.body;
          const controls = root.querySelectorAll("button,input,select,textarea,summary,label,p,h1,h2,h3");
          const overflow = Array.from(controls).filter(el=>{
            if(!el.checkVisibility() || el.closest("table, .tableWrap, .menuPanel")) return false;
            const r = el.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth+1);
          }).map(el=>el.id || el.textContent.trim().slice(0,40));
          return {width:innerWidth,content:document.documentElement.scrollWidth,overflow};
        },container);
        if(viewport.content > viewport.width+1 || viewport.overflow.length) issues.push([name,viewport]);
        console.log(name, results.length + " axe rule violations", JSON.stringify(viewport));
      };
      const checkWidths = async(view,name,container)=>{
        for(const width of [320,390,768]){
          await view.setViewportSize({width,height:844});
          await check(view,name+" at "+width,container);
        }
      };
      if(surface === "inspector"){
        await enter("#tab-inputs");
        const first = page.locator("#linesTbody tr").first();
        const select = first.locator(".rowSelect");
        await select.focus(); await page.keyboard.press("Space");
        await first.getByRole("button",{name:/inspect/i}).press("Enter");
        assert.equal(await page.locator("#estimateInspector").evaluate(e=>e.open),true);
        await check(page,"estimate inspector desktop","#estimateInspector");
        if(await page.locator("#buildUpDetails").count()) await enter("#buildUpDetails > summary");
        await checkWidths(page,"estimate inspector and build-up","#estimateInspector");
        await page.keyboard.press("Escape");
        assert.equal(await page.locator("#estimateInspector").evaluate(e=>e.open),false);
      }else if(surface === "risk"){
        await enter('#desk-inputs [data-drawer="riskRegisterCard"]');
        await enter("#btnAddRisk");
        const input = page.locator('#riskEvents [data-risk-field="name"]').first();
        assert.ok(await input.evaluate(el=>el===document.activeElement));
        await input.fill("Integration delay"); await input.press("Tab");
        await check(page,"populated risk register desktop","#riskRegisterCard");
        await checkWidths(page,"populated risk register","#riskRegisterCard");
        // A sticky header must not intercept the settings control after input focus.
        await page.locator('#desk-inputs [data-drawer="settingsDesk"]').click({trial:true});
      }else if(surface === "schedule"){
        await enter('#desk-inputs [data-drawer="settingsDesk"]');
        await page.locator("#chkLayerSchedUnc").focus(); await page.keyboard.press("Space");
        await page.locator("#scheduleCaseEditor").waitFor({state:"visible"});
        await page.locator('[data-schedule-field="probability"]').fill("25");
        await page.keyboard.press("Tab");
        await check(page,"schedule case desktop","#scheduleCaseEditor");
        await checkWidths(page,"schedule case","#scheduleCaseEditor");
      }else if(surface === "comparison"){
        await enter("#tab-compare");
        if(!await page.locator("#comparisonPin").isVisible()) await enter("#reconcileCard > summary");
        await enter("#comparisonPin");
        await enter("#comparisonRun");
        await page.locator("#comparisonReport table").first().waitFor();
        await check(page,"scenario comparison desktop","#reconcileCard");
        await checkWidths(page,"scenario comparison","#reconcileCard");
      }else if(surface === "funding"){
        await enter("#btnRun"); await page.waitForFunction(()=>diag.lastRunOk===true);
        await enter("#tab-charts");
        await page.locator("#decisionPercentile").fill("85"); await page.keyboard.press("Tab");
        const pending = page.waitForEvent("download");
        await enter("#decisionDownload");
        const html = await readFile(await (await pending).path(),"utf8");
        const report = await browser.newPage({viewport:{width:1280,height:900}});
        await report.setContent(html);
        assert.ok(await report.getByRole("link",{name:/editable model/i}).count());
        await check(report,"downloaded decision report desktop");
        await checkWidths(report,"downloaded decision report");
        await report.close();
      }else if(["fiscal","checks","run-pair"].includes(surface)){
        await enter("#btnRun");
        await page.waitForFunction(()=>diag.lastRunOk===true);
        const tab=surface==="run-pair" ? "compare" : surface;
        await enter("#tab-"+tab);
        if(surface==="run-pair"){
          await enter("#comparePinRun");
          await enter("#tab-inputs");
          const cost=page.locator("#linesTbody [data-k=baseCost]").first();
          await cost.fill("940000"); await cost.press("Tab");
          const before=await page.evaluate(()=>state.lastMeta.runId);
          await enter("#btnRun");
          await page.waitForFunction(id=>state.lastMeta.runId!==id,before);
          await enter("#tab-compare");
          await page.locator("#runComparison .pair-numbers").first().waitFor();
        }
        await check(page,surface+" desktop","#panel-"+tab);
        await checkWidths(page,surface,"#panel-"+tab);
      }else throw new Error("Unknown surface " + surface);
      await page.close();
    }
    assert.deepEqual(issues,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
