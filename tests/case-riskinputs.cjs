// Offline verification of the discrete-event input choices and both run paths.
// CASE_OLD_ENTRY optionally points to a preserved 5.3.1 HTML for a rollback check.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const {chromium}=require("playwright");
const url=process.env.CASE_URL || pathToFileURL(path.resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;
const fixture={
  settings:{baseYearFY:2027,outputBasis:"BY",iterations:10000,sampling:"MC",seed:12345,
    layers:{costUnc:false,varUnc:false,corr:false,scheduleUnc:false,riskReg:true},
    riskEvents:[{id:"fixture",name:"Additional test",activeCase:"untreated",
      untreated:{probability:0.5,low:0,high:120},mitigated:{probability:0.25,low:0,high:0},
      mitigation:"Add a review",overlap:"Outside the base",
      allocations:[{id:"a",wbs:"1",appn:"3400",fy:2027,percent:50},{id:"b",wbs:"2",appn:"3400",fy:2028,percent:50}]}]},
  lines:[{id:"base",name:"Base",wbs:"1",dist:"DET",baseMode:"NUMBER",baseCost:0,appn:"3400",start:"2026-10-01",end:"2027-09-30"}],
  vars:[],inflationTables:{"3400":{label:"Illustrative",levels:{FY2027:1,FY2028:1.2}}}
};
const close=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<=t,a+" vs "+b);
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH || process.env.CASE_BROWSER || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
  const errors=[];
  const page=async(fallback=false,entry=url)=>{
    const p=await b.newPage({offline:true,reducedMotion:"reduce",viewport:{width:1440,height:920}});
    p.setDefaultTimeout(15000);
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",m=>{if(m.type()==="error") errors.push(m.text());});
    if(fallback) await p.addInitScript(()=>{window.Worker=undefined;});
    await p.goto(entry);
    await p.locator("#desk").waitFor();
    return p;
  };
  const load=async(p,value,expected=true)=>{
    await p.locator("#packFile").setInputFiles({name:"risk.case.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(value))});
    await p.locator("#btnImportApply").waitFor();
    assert.equal(await p.locator("#btnImportApply").isEnabled(),expected,await p.innerText("#importErrorsBody"));
    if(expected) await p.selectOption("#importMode","REPLACE");
    await p.click(expected?"#btnImportApply":"#btnImportClose");
    await p.locator("#btnImportApply").waitFor({state:"hidden"});
  };
  const run=async p=>{
    const prior=await p.evaluate(()=>state.lastMeta?.runId);
    await p.click("#btnRun");
    await p.waitForFunction(id=>diag.lastRunOk===false || (diag.lastRunOk && state.lastMeta.runId!==id),prior);
    const data=await p.evaluate(()=>({
      ok:diag.lastRunOk,error:document.getElementById("statusBox").textContent,
      execution:state.lastMeta?.execution,method:state.lastMeta?.riskMethod,summary:state.lastSummary,
      occurrences:state.lastMeta?.riskOutcomes?.[0].occurrences,
      totals:Array.from(lastResultsFull?.totals || []),fy:state.lastFy
    }));
    assert.ok(data.ok,data.error);
    return data;
  };
  try{
    const p=await page();
    await load(p,fixture);
    const baseline=await run(p);
    assert.equal(baseline.summary.pe,30);
    assert.equal(baseline.execution,"Web Worker");
    assert.match(baseline.method,/uniform/);
    const before=p.locator("[data-risk-case=untreated]"),after=p.locator("[data-risk-case=mitigated]");
    const open=async()=>{
      await p.click("#tab-inputs");
      if(!await after.isVisible()) await p.click('#desk-inputs [data-drawer="riskRegisterCard"]');
    };
    await open();
    const control=(box,k)=>box.locator('[data-risk-field="'+k+'"]');
    const edit=async(box,k,v)=>{
      const field=control(box,k);
      await field.fill(String(v));
      await field.press("Tab");
    };
    const change=async(box,kind)=>control(box,"shape").selectOption(kind);
    await change(before,"TRI");
    assert.equal(await control(before,"low").inputValue(),"0");
    assert.equal(await control(before,"high").inputValue(),"120");
    assert.match(await before.innerText(".risk-fit"),/mode between/i);
    await edit(before,"mode",150);
    assert.equal(await control(before,"mode").getAttribute("aria-invalid"),"true");
    await p.click("#btnRun");
    assert.match(await p.textContent("#statusBox"),/mode between/i);
    assert.equal(await p.evaluate(()=>state.lastMeta.riskMethod),baseline.method);
    await open();
    await edit(before,"mode",30);
    assert.match(await before.innerText(".risk-fit"),/\$50 × 50% = \$25 expected BY/);
    assert.match(await p.innerText("#runStamp"),/Edited since run/i);
    const exact=async()=>{
      const {total,fy,reconcile}=await p.evaluate(()=>{
        const f=fiscalProfile();
        return {total:f.total,fy:f.totals,reconcile:deterministicComparison(state).total};
      });
      close(total,reconcile);
      return {total,fy};
    };
    assert.deepEqual(await exact(),{total:25,fy:[12.5,12.5]});
    const tri=await run(p);
    assert.equal(tri.occurrences,baseline.occurrences);
    assert.equal(tri.summary.pe,25);
    close(tri.summary.mean,25,1.5);
    assert.ok(tri.summary.min>=0 && tri.summary.max<=120);
    await open();
    await change(before,"PERT");
    assert.equal(await control(before,"mode").inputValue(),"30");
    assert.deepEqual(await exact(),{total:20,fy:[10,10]});
    await change(after,"LOGN_CV");
    await edit(after,"mean",100);
    await edit(after,"cv",-5);
    assert.match(await after.innerText(".risk-fit"),/nonnegative coefficient/);
    await edit(after,"cv",25);
    assert.match(await after.innerText(".risk-fit"),/\$100 × 25% = \$25 expected BY/);
    const pert=await run(p);
    assert.equal(pert.summary.pe,20);
    assert.equal(pert.occurrences,baseline.occurrences);
    assert.match(pert.method,/impactSpec v1/);
    close(pert.summary.mean,20,1.5);
    assert.ok(pert.summary.min>=0 && pert.summary.max<=120);
    const download=async selector=>{
      const [d]=await Promise.all([p.waitForEvent("download"),p.click(selector)]);
      return fs.readFile(await d.path(),"utf8");
    };
    const csv=await download("#btnExport");
    assert.match(csv,/UntreatedModeBY/); assert.match(csv,/PERT,30/); assert.match(csv,/LOGN_CV,,,,100,25,100,25/);
    await p.click("#tab-charts");
    const report=await download("#decisionDownload");
    assert.match(report,/Beta-PERT/); assert.match(report,/mode \$30\.00/);
    const pkg=await p.evaluate(()=>buildScenarioPackageFromState(state));
    const slim=await p.evaluate(()=>buildScenarioPackageFromState(state,{includeNotes:false}));
    const event=slim.scenario.settings.riskEvents[0];
    assert.deepEqual(event.untreated,{probability:0.5,impactSpec:{kind:"PERT",version:1,low:0,mode:30,high:120}});
    assert.deepEqual(event.mitigated,{probability:0.25,impactSpec:{kind:"LOGN_CV",version:1,mean:100,cv:25}});
    assert.equal(event.overlap,undefined);
    const q=await page(true);
    await load(q,slim);
    const replay=await run(q);
    assert.equal(replay.execution,"Chunked fallback");
    assert.deepEqual(replay.totals,pert.totals);
    assert.deepEqual(replay.fy,pert.fy);
    const bad=structuredClone(pkg);
    bad.scenario.settings.riskEvents[0].untreated.impactSpec.version=2;
    await load(q,bad,false);
    bad.scenario.settings.riskEvents[0].untreated.impactSpec={version:1,kind:"LOGN_Q",p10:0,p90:1};
    await load(q,bad,false);
    bad.scenario.settings.riskEvents[0].untreated.impactSpec={version:1,kind:"LOGN_CV",mean:10,cv:"not numeric"};
    await load(q,bad,false);
    assert.deepEqual(await q.evaluate(()=>state.settings.riskEvents[0].untreated),event.untreated);
    await q.reload();await q.locator("#desk").waitFor();
    assert.deepEqual(await q.evaluate(()=>state.settings.riskEvents[0].untreated),event.untreated);
    if(process.env.CASE_OLD_ENTRY){
      const old=await page(false,pathToFileURL(path.resolve(process.env.CASE_OLD_ENTRY)).href);
      await load(old,fixture);
      assert.deepEqual((await run(old)).totals,baseline.totals);
      await load(old,pkg,false);
      await old.close();
      console.log("Preserved uniform trials and rejected unsupported impact fits in old build.");
    }
    await open();
    await p.selectOption('[data-risk-field="activeCase"]',"mitigated");
    assert.deepEqual(await exact(),{total:25,fy:[12.5,12.5]});
    await edit(after,"probability",1);
    const cv=await run(p);
    close(cv.summary.mean,100,1.25); close(cv.summary.stdev,25,1.25);
    await open();
    await change(after,"LOGN_Q");
    await edit(after,"p10",50);
    await edit(after,"p90",40);
    assert.match(await after.innerText(".risk-fit"),/P90 at or above P10/);
    await edit(after,"p90",200);
    // Geometric midpoint = $100. In log space, one SD is ln(2)/z90.
    const expected=100*Math.exp(0.5*(Math.log(2)/1.2815515655446004)**2);
    close((await exact()).total,expected);
    const sample=await run(p);
    close(sample.summary.pe,expected);close(sample.summary.mean,expected,3);
    close(sample.summary.p50,100,3);
    const logPkg=await p.evaluate(()=>buildScenarioPackageFromState(state));
    await load(q,logPkg);
    assert.deepEqual((await run(q)).totals,sample.totals);
    const checks=await p.evaluate(()=>{
      const at=(kind,values,u)=>riskImpactAt(riskImpactFit({impactSpec:{version:1,kind,...values}}),u);
      const q={p10:50,p90:200};
      return [at("LOGN_Q",q,0.1),at("LOGN_Q",q,0.9),at("LOGN_Q",{p10:7,p90:7},0.3),
        at("LOGN_CV",{mean:7,cv:0},0.95),at("TRI",{low:0,mode:0,high:100},0.75),
        at("PERT",{low:0,mode:0,high:100},1-0.5**5),at("PERT",{low:7,mode:7,high:7},0.9)];
    });
    [50,200,7,7,50,50,7].forEach((v,i)=>close(v,checks[i],1e-5));
    await open();
    await edit(after,"p90",50);
    await p.locator("#inOutputBasis").evaluate(el=>{el.value="TY";el.dispatchEvent(new Event("change",{bubbles:true}));});
    assert.deepEqual(await exact(),{total:55,fy:[25,30]});
    const ty=await run(p);
    assert.equal(ty.summary.mean,55);
    await open();
    for(const width of [768,390,320]){
      await p.setViewportSize({width,height:844});
      assert.deepEqual(await p.locator("#riskRegisterCard").evaluate(el=>Array.from(el.querySelectorAll("input,select,button")).filter(n=>{
        const r=n.getBoundingClientRect();return r.left < -1 || r.right>innerWidth+1;
      }).map(n=>n.outerHTML)),[]);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS bounded and lognormal impacts, analytical means and quantiles, matched occurrences, TY allocations, validation, reports, no-notes replay, fallback, narrow view",b.version());
  }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
