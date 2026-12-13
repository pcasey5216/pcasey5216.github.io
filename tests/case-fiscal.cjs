// Hand calculations independent of CASE's allocation, sampling and index methods.
const assert=require("node:assert/strict");
const {readFile}=require("node:fs/promises");
const {resolve}=require("node:path");
const {pathToFileURL}=require("node:url");
const {chromium}=require("playwright");
const entry=process.env.CASE_TEST_URL || pathToFileURL(resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;
const settings={baseYearFY:2027,outputBasis:"BY",iterations:1000,sampling:"LHS",seed:728};
const fixture={
  name:"Two-year integration",wbsTemplateId:"",settings,vars:[],
  lines:[
    {id:"build",name:"Assembly",baseCost:100,baseMode:"NUMBER",dist:"DET",wbs:"1.2.3",appn:"3400",
      start:"2026-10-01",end:"2028-09-30",phasing:{type:"CUSTOM_FY",fy:{FY2027:50,FY2028:50}}},
    {id:"fee",name:"Permit",baseCost:40,baseMode:"NUMBER",dist:"DET",wbs:"1.2",appn:"3600",
      start:"2027-10-01",end:"2028-09-30"}
  ],
  inflationTables:{"3400":{label:"Assembly",levels:{FY2027:100,FY2028:110}},"3600":{label:"Permits",levels:{FY2027:200,FY2028:220}}}
};
const near=(a,b,limit=1e-8)=>assert.ok(Math.abs(a-b)<limit,a+" compared to "+b);
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || process.env.CASE_BROWSER || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try{
    const page=await browser.newPage({viewport:{width:1500,height:920},reducedMotion:"reduce"});
    const errors=[];
    page.on("pageerror",err=>errors.push(err.message));
    page.setDefaultTimeout(10000);
    await page.goto(entry);
    if(await page.locator("#btnWelcomeClose").isVisible()) await page.locator("#btnWelcomeClose").click();
    const load=async scenario=>{
      await page.locator("#packFile").setInputFiles({name:"fiscal-package.json",mimeType:"application/json",
        buffer:Buffer.from(JSON.stringify({type:"CASE_SCENARIO_PACKAGE",schemaVersion:1,scenario}))});
      await page.locator("#importMode").selectOption("REPLACE");
      await page.locator("#btnImportApply").click();
      await page.locator("#tab-fiscal").click();
      await page.locator("#fy-mode").selectOption("point");
    };
    const run=async()=>{
      const prior=await page.evaluate(()=>state.lastMeta?.runId);
      await page.locator("#btnRun").click();
      await page.waitForFunction(id=>state.lastMeta?.runId && state.lastMeta.runId!==id,prior);
      await page.locator("#tab-fiscal").click();
      await page.locator("#fy-mode").selectOption("mean");
      const result=await page.evaluate(()=>{
        const data=fiscalProfile("mean");
        return {summary:state.lastSummary,years:state.lastFy.mean,checks:data.checks,totals:data.totals};
      });
      assert.ok(result.checks.every(c=>c.ok),JSON.stringify(result.checks));
      result.totals.forEach((t,i)=>near(t,result.years[i]));
      return result;
    };
    const cells=(row=".fy-program")=>page.locator("#desk-fiscal "+row+" td").allTextContents();
    const annual=async (expected,mean)=>{
      assert.deepEqual(await cells(),expected);
      const result=await run();
      assert.deepEqual(await cells(),expected);
      near(result.summary.pe,mean); near(result.summary.mean,mean);
    };
    await load(fixture);
    assert.deepEqual(await cells('[data-group="1.2"]'),["$50","$90","$140"]);
    assert.deepEqual(await cells('[data-group="1.2.3"]'),["$50","$50","$100"]);
    assert.deepEqual(await cells('[data-line-id="fee"]'),["—","$40","$40"]);
    await annual(["$50","$90","$140"],140);
    const ty=structuredClone(fixture);
    ty.settings.outputBasis="TY";
    await load(ty);
    await annual(["$50","$99","$149"],149);
    await page.locator("#fy-group").selectOption("appn");
    assert.deepEqual(await cells('[data-group="3400"]'),["$50","$55","$105"]);
    await page.locator("#fy-period").selectOption("cumulative");
    assert.deepEqual(await cells(),["$50","$149","$149"]);
    await page.locator("#fy-fold").click();
    assert.equal(await page.locator("#desk-fiscal .fy-line").count(),0);
    await page.locator("#fy-fold").click();
    await page.locator("#fy-period").selectOption("annual");
    await page.locator("#fy-group").selectOption("wbs");
    await page.locator('#desk-fiscal [data-line-id="fee"] .fy-value').first().click();
    assert.match(await page.locator("#traceContext").textContent(),/Captured inputs/);
    await page.locator("#traceClose").click();
    await page.reload();
    await page.locator("#tab-fiscal").click();
    await page.locator("#fy-mode").selectOption("mean");
    assert.deepEqual(await cells(),["$50","$99","$149"]);

    // Two inclusive days, one on each side of the federal FY boundary.
    const boundary=structuredClone(fixture);
    Object.assign(boundary.lines[0],{start:"2027-09-30",end:"2027-10-01",phase:"PARTIAL_FISCAL"});
    delete boundary.lines[0].phasing;
    Object.assign(boundary.lines[1],{name:"=42+1",baseCost:0,wbs:""});
    await load(boundary);
    assert.deepEqual(await cells('[data-group="UNASSIGNED"]'),["—","$0","$0"]);
    await annual(["$50","$50","$100"],100);
    const [download]=await Promise.all([page.waitForEvent("download"),page.locator("#fy-csv").click()]);
    const csv=await readFile(await download.path(),"utf8");
    assert.match(csv,/FY2027,FY2028,Total/);
    assert.match(csv,/,'=42\+1,/);
    assert.equal(csv.trim().split("\n").length,3,"line-only CSV");
    const id=await page.evaluate(()=>state.lastMeta.runId);
    assert.ok(csv.includes(id));
    await page.locator("#fy-copy").click();
    await page.getByText("Copied 2 rows").waitFor();
    await page.setViewportSize({width:360,height:800});
    await page.locator(".fy-first").waitFor();
    assert.match(await page.locator(".fy-first").innerText(),/FY2028/);
    assert.ok(await page.evaluate(()=>{
      const grid=document.querySelector(".fy-scroll");
      return document.documentElement.scrollWidth<=innerWidth && grid.scrollWidth>grid.clientWidth;
    }));
    await page.locator("#fy-mode").selectOption("point");
    await page.locator('#desk-fiscal [data-line-id="fee"] .fy-value').first().click();
    await page.locator("#desk-fiscal").waitFor({state:"hidden"});
    assert.equal(await page.evaluate(()=>document.activeElement.closest("tr")?.dataset.id),"fee");
    await page.setViewportSize({width:1500,height:920});
    const cost=page.locator('#linesTbody tr[data-id="fee"] [data-k="baseCost"]');
    await cost.fill("25");
    await cost.press("Tab");
    await page.locator("#tab-fiscal").click();
    assert.deepEqual(await cells(),["$50","$75","$125"]);
    await page.locator("#fy-mode").selectOption("mean");
    assert.deepEqual(await cells(),["$50","$50","$100"]);
    assert.match(await page.locator("#desk-fiscal .fy-heading").textContent(),/Prior inputs/);
    await page.locator("#tab-inputs").click();
    await cost.fill("");
    await cost.press("Tab");
    await page.locator("#tab-fiscal").click();
    await page.locator("#fy-mode").selectOption("point");
    assert.match(await page.locator("#desk-fiscal .fy-warning").textContent(),/Missing base cost/);
    assert.equal(await page.locator("#desk-fiscal table").count(),0);

    const missing=structuredClone(ty);
    delete missing.inflationTables["3600"].levels.FY2028;
    await load(missing);
    assert.match(await page.locator("#desk-fiscal .fy-warning").innerText(),/3600 · FY2028 missing index/);
    // Retained previous-level fallback on $40 fee. $50 + $55 + $40 = $145.
    assert.deepEqual(await cells(),["$50","$95","$145"]);
    const random=structuredClone(ty);
    Object.assign(random.lines[0],{dist:"UNIF",lowPct:-20,highPct:20});
    await load(random);
    const a=await run(), b=await run();
    assert.deepEqual(a.summary,b.summary);
    near(a.summary.mean,149,0.1);
    near(a.summary.p80,161.6,0.1); // 80th percentile of [80,120] × 1.05 + 44
    assert.ok(a.summary.stdev>0);
    const error=await page.evaluate(()=>{
      try{fiscalProfile("point",{...state,lines:[{...state.lines[0],baseCost:-1}]});}
      catch(e){return e.message;}
    });
    assert.match(error,/Base cost must be/);
    assert.deepEqual(errors,[]);
    console.log("PASS FY profile",browser.version(),"BY 50/90, TY 50/99, inclusive dates, WBS/APPN, unassigned/zero, missing index, replay, copy/CSV, narrow drillback, seeded LHS");
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
