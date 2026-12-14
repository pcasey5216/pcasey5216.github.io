// Exercise actual completed runs, including eviction, re-opening, and both exports.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {chromium} = require("playwright");
const entry = process.env.CASE_URL || pathToFileURL(path.resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;

(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH || process.env.CASE_BROWSER || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try{
    const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"});
    const errors=[];
    p.on("pageerror",error=>errors.push(error.message));
    p.setDefaultTimeout(12000);
    const closeWelcome=async()=>{if(await p.locator("#btnWelcomeClose").isVisible()) await p.click("#btnWelcomeClose");};
    const open=async()=>{await p.getByRole("tab",{name:/compare runs/i}).click(); await p.waitForSelector("#comparePinRun");};
    const run=async()=>{
      const previous=await p.evaluate(()=>state.lastMeta?.runId || null);
      await p.click("#btnRun");
      await p.waitForFunction(id=>state.lastMeta?.runId && state.lastMeta.runId!==id,previous);
      return p.evaluate(()=>state.lastMeta.runId);
    };
    const report=async id=>{
      const [d]=await Promise.all([p.waitForEvent("download"),p.click(id)]);
      return fs.readFile(await d.path(),"utf8");
    };
    await p.goto(entry);
    await closeWelcome();
    await p.evaluate(()=>{
      state.lines=[{...newLine(),id:"A",name:"Kit",baseMode:"NUMBER",baseCost:100,dist:"DET",wbs:"1",
        start:"2026-10-01",end:"2027-09-30",phase:"PARTIAL_FISCAL",inflRule:"OFF",
        phasing:{type:"FLAT",start:"2026-10-01",end:"2027-09-30",fy:{}}}];
      state.settings={...defaultModelSettings(),iterations:200,seed:17,baseYearFY:2027,sampling:"MC"};
      state.wbsTemplateId="";
      state.vars=[];
      render();
    });
    const baseline=await run();
    await open();
    // Move focus before persistence completes, while Compare Runs is still open.
    await p.evaluate(()=>{
      document.querySelector("#comparePinRun").click();
      document.querySelector("#tab-inputs").focus();
    });
    await p.getByRole("button",{name:"Unpin",exact:true}).waitFor();
    assert.equal(await p.evaluate(()=>document.activeElement.id),"tab-inputs");
    await p.getByRole("tab",{name:/WBS.*inputs/i}).click();
    const field=p.locator('#linesTbody [data-k="baseCost"]').first();
    await field.fill("150"); await field.press("Tab");
    const candidate=await run();
    await open();
    const metric=name=>p.locator("#runComparison .pair-numbers tr").filter({has:p.getByRole("rowheader",{name,exact:true})});
    assert.equal(await p.inputValue("#compareBaselineSource"),baseline);
    assert.equal(await p.inputValue("#compareCandidate"),candidate);
    for(const name of ["Point estimate","Mean","P50","P80","P90","FY2027"]){
      assert.deepEqual(await metric(name).locator("td").allTextContents(),["$100.00","$150.00","+$50.00"]);
    }
    assert.match(await metric("Budget coverage").locator("td").last().textContent(),/^-100\.0+ pp$/);
    await p.click("#compareBudget");
    assert.equal(await p.evaluate(()=>document.activeElement.id),"inBudget");
    await p.fill("#inBudget","$150"); await p.locator("#inBudget").press("Tab");
    await open();
    assert.match(await metric("Budget coverage").locator("td").last().textContent(),/^0\.0+ pp$/);
    await p.click("#compareBudget");
    await p.fill("#inBudget","100"); await p.locator("#inBudget").press("Tab");
    await open();
    assert.match(await p.locator("#runComparison").innerText(),/Base cost/);
    const evidence=JSON.parse(await report("#compareDownload"));
    assert.equal(evidence.baseline.meta.inputs.lines[0].baseCost,100);
    assert.equal(evidence.candidate.meta.inputs.lines[0].baseCost,150);
    assert.deepEqual(evidence.covered,[200,0]);
    assert.equal(evidence.metrics.at(-1).at(-1),-1);

    await p.evaluate(()=>{
      state.settings.layers.corr=false;
      state.settings.seed=33;
      state.vars=[newVar({id:"v",name:"FACTOR",value:3,type:"SCALAR",unit:"COUNT"})];
      state.lines[0].name="=HYPERLINK(1)";
      state.lines[0].baseCost=90;
      render();
    });
    const third=await run();
    await open();
    const csv=await report("#compareCsv");
    assert.match(csv,/Sampling changed/);
    assert.match(csv,/Multiple inputs changed/);
    assert.match(csv,/Layers · Correlation/);
    assert.ok(csv.includes("'=HYPERLINK(1)"));
    assert.ok(csv.includes("Program,P80,100,90,-10,USD"));
    await p.selectOption("#compareCandidate",candidate);
    assert.equal(await metric("P80").locator("td").last().textContent(),"+$50.00");
    assert.equal(await p.inputValue("#compareCandidate"),candidate);
    await p.selectOption("#compareCandidate",third);

    await p.evaluate(()=>{state.settings.outputBasis="TY"; render();});
    for(let i=0;i<5;i++) await run();
    await open();
    assert.match(await p.locator("#runComparison").innerText(),/Deltas unavailable/);
    assert.equal(await metric("P80").locator("td").last().textContent(),"—");
    assert.equal(await p.evaluate(id=>state.runHistory.some(r=>r.runId===id),baseline),false);
    assert.equal(await p.inputValue("#compareBaselineSource"),baseline);
    await p.reload();
    await closeWelcome(); await open();
    assert.equal(await p.inputValue("#compareBaselineSource"),baseline);
    assert.equal(await p.locator("#compareCandidate option").count(),6);
    await p.selectOption("#compareCandidate",third);
    assert.equal(await metric("P80").locator("td").last().textContent(),"-$10.00");
    assert.match(await metric("Budget coverage").locator("td").last().textContent(),/^0\.0+ pp$/);
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:850});
      assert.equal(await p.locator("#runComparison").evaluate(box=>box.scrollWidth<=box.clientWidth+1),true);
    }
    await p.click("#comparePinRun");
    await p.getByRole("button",{name:"Pin baseline",exact:true}).waitFor();
    await p.reload();
    await closeWelcome(); await open();
    assert.equal(await p.locator("#comparePinRun").textContent(),"Pin baseline");
    assert.deepEqual(errors,[]);
    console.log("PASS comparison: program + FY deltas, coverage, settings, CSV and JSON, pin survives eviction and reload, BY/TY mismatch, unpin.");
  }finally{await b.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
