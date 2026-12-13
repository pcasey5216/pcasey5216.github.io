const assert = require("node:assert/strict");
const {readFile} = require("node:fs/promises");
const {resolve} = require("node:path");
const {pathToFileURL} = require("node:url");
const {chromium} = require("playwright");
const entry = process.env.CASE_URL || pathToFileURL(resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;
const fixture = {
  settings:{iterations:200,seed:12345,sampling:"MC",baseYearFY:2026,outputBasis:"BY"},
  vars:[["q","QTY",10],["r","RATE",100]].map(([id,name,value])=>({id,name,value,type:"SCALAR",unit:"COUNT",dist:"DET"})),
  lines:[
    {id:"kit",name:"Kits",wbs:"1.1",baseCost:0,baseMode:"FORMULA",baseExpr:"QTY * RATE",dist:"DET",start:"2025-10-01",end:"2026-09-30"},
    {id:"fixed",name:"Unchanged line",wbs:"1.2",baseCost:75,baseMode:"NUMBER",dist:"DET",start:"2026-10-01",end:"2027-09-30"}
  ]
};

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CASE_BROWSER || undefined});
  try{
    const setup = async()=>{
      const page = await browser.newPage({viewport:{width:1440,height:900}});
      page.setDefaultTimeout(12000);
      page.on("dialog", d=>d.accept(d.type()==="prompt" ? "Hardware baseline" : undefined));
      await page.goto(entry);
      if(await page.locator("#btnWelcomeClose").isVisible()) await page.locator("#btnWelcomeClose").click();
      return page;
    };
    const load = async(page, contents)=>{
      await page.locator("#packFile").setInputFiles({name:"Hardware.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(contents))});
      await page.locator("#importMode").selectOption("REPLACE");
      await page.locator("#btnImportApply").click();
    };
    const drawer = async(page,id)=>{
      await page.locator("#tab-inputs").click();
      if(!await page.locator("#"+id+"[open]").isVisible()){
        await page.locator('[data-drawer="'+id+'"]').first().click();
      }
    };
    const reconciliation = async page=>{
      await page.locator("#tab-compare").click();
      if(!await page.locator("#comparisonRun").isVisible()) await page.locator("#reconcileCard > summary").click();
    };
    const edit = async(page,name,value)=>{
      await drawer(page,"varsCard");
      const field = page.locator("#varsTbody tr").filter({has:page.locator('input[data-k=name][value="' + name + '"]')}).locator('input[data-k=value]');
      await field.fill(String(value)); await field.press("Tab");
    };
    const compare = async(page)=>{
      await reconciliation(page);
      await page.locator("#comparisonRun").click();
      const report = page.locator("#comparisonReport");
      await report.locator("table").first().waitFor();
      return report;
    };
    const page = await setup();
    await load(page,fixture);
    await drawer(page,"scenarioCard");
    await page.locator("#btnScenarioSaveAs").click();
    const named = await page.locator("#scenarioSelect").inputValue();
    await reconciliation(page);
    await page.locator("#comparisonSource").selectOption(named);
    await page.locator("#comparisonPin").click();
    await edit(page,"QTY",12);
    let report = await compare(page);
    assert.match(await report.locator("p").first().textContent(),/\$1,075\.00.*\$1,275\.00.*\$200\.00/);
    const row = (scope,name)=>report.getByRole("region",{name:scope,exact:true}).getByRole("row").filter({has:page.getByRole("cell",{name,exact:true})});
    assert.equal(await row("Cost line","Unchanged line").locator("td").last().textContent(),"$0.00");
    assert.equal(await row("WBS roll-up","1.1").locator("td").last().textContent(),"$200.00");
    assert.equal(await row("Fiscal year","FY2026").locator("td").last().textContent(),"$200.00");
    await edit(page,"RATE",120);
    assert.equal(await page.locator("#comparisonReport table").count(),0,"edited model invalidates the viewed comparison");
    await drawer(page,"settingsDesk");
    await page.locator("#inSeed").fill("22"); await page.locator("#inSeed").press("Tab");
    report = await compare(page);
    assert.match(await report.locator("p").first().textContent(),/\$1,515\.00.*\$440\.00/);
    assert.match(await report.textContent(),/Interaction between changed inputs accounts for \$40\.00/);
    assert.match(await report.textContent(),/Setting · seed/);
    // Explicit changes and a frozen copy transfer through the complete model package.
    await drawer(page,"scenarioCard");
    await page.locator("#btnPackExport").click();
    const downloading = page.waitForEvent("download");
    await page.locator("#btnPkgExportDownload").click();
    const pack = JSON.parse(await readFile(await (await downloading).path(),"utf8"));
    assert.equal(pack.scenario.comparison.model.vars.find(v=>v.name==="QTY").value,10);
    assert.ok(pack.scenario.comparison.overrides.some(c=>c.scope==="vars" && c.key==="q" && c.after.value===12));
    const fresh = await setup(); await load(fresh,pack);
    assert.match(await (await compare(fresh)).textContent(),/\$440\.00/);
    await fresh.locator("#comparisonRestore").click();
    const state = p=>p.evaluate(()=>JSON.parse(localStorage.getItem("case_v4_0_state")));
    assert.equal((await state(fresh)).vars.find(v=>v.name==="QTY").value,10);
    await fresh.locator("#tab-inputs").click();
    await fresh.locator("#btnUndo").click();
    assert.equal((await state(fresh)).vars.find(v=>v.name==="QTY").value,12);
    await page.locator("#btnPkgExportClose").click();
    await drawer(page,"scenarioCard");
    await page.locator("#scenarioSelect").selectOption(named);
    await page.locator("#btnScenarioLoad").click();
    assert.equal((await state(page)).vars.find(v=>v.name==="RATE").value,100);
    assert.equal((await state(page)).comparison ?? null,null);
    console.log("PASS F04 isolated $200 effect, unchanged line, WBS and FY, $40 interaction, seed, independent package, exact baseline restore and undo");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
