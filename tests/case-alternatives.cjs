// Offline workflow across completed simulations, archived choices and sealed evidence.
const assert=require("node:assert/strict");
const path=require("node:path");
const fs=require("node:fs/promises");
const {pathToFileURL}=require("node:url");
const {chromium}=require("playwright");
const entry=pathToFileURL(path.resolve(process.env.CASE_HTML||path.join(__dirname,"../Cost_Analysis_Simulation_Engine.html"))).href;
const output=process.env.CASE_COA_EVIDENCE;
const errors=[];
async function open(b){
  const p=await b.newPage({viewport:{width:1470,height:980},reducedMotion:"reduce",offline:true});
  p.setDefaultTimeout(15000);
  p.on("pageerror",e=>errors.push(e.message));
  p.on("request",r=>{if(/^https?:/.test(r.url())) errors.push(r.url());});
  await p.goto(entry);
  await welcome(p);
  return p;
}
async function welcome(p){
  if(await p.locator("#btnWelcomeClose").isVisible()) await p.click("#btnWelcomeClose");
}
async function run(p){
  const old=await p.evaluate(()=>state.lastMeta?.runId);
  await p.click("#btnRun");
  await p.waitForFunction(id=>state.lastMeta?.runId && state.lastMeta.runId!==id,old);
  const res=await p.evaluate(async()=>{
    const id=state.lastMeta.runId, item=(await caseReview.list()).find(v=>v.run.meta.runId===id);
    return {id,ref:item?.id,message:caseReview.status()};
  });
  assert.ok(res.ref,res.message);
  return res;
}
async function pin(p){
  await p.click("#tab-compare");
  await p.click("#comparePinRun");
  await p.getByRole("button",{name:"Unpin",exact:true}).waitFor();
}
async function show(p){
  await p.click("#tab-compare");
  await p.focus("#coaPanel>summary");
  await p.keyboard.press("Enter");
  await p.waitForSelector("#coaImport");
}
async function add(p,r){
  await p.selectOption("#coaCandidate",r.ref);
  await p.click("#coaAdd");
  await p.waitForFunction(id=>Array.from(document.querySelectorAll("#coaPanel select[id^=coaRef]")).some(el=>el.value===id),r.ref);
}
async function archive(p){
  const [download]=await Promise.all([p.waitForEvent("download"),p.click("#coaExport")]);
  return JSON.parse(await fs.readFile(await download.path(),"utf8"));
}
async function restore(p,archive){
  await p.setInputFiles("#coaFile",{name:"alternatives.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(archive))});
}
const values=(p,name)=>p.locator("#coaMatrix tr").filter({has:p.getByRole("rowheader",{name,exact:true})}).locator("td").allTextContents();
async function metadata(p){
  await p.fill("#coaOwner","Cost lead");
  await p.fill("#coaObjective","Compare the funding limits");
  await p.fill("#coaReason","Test the three model variants.");
}
async function captures(p){
  for(const [width,height,theme] of [[1470,980,"light"],[390,844,"dark"],[320,780,"light"]]){
    await p.setViewportSize({width,height});
    await p.selectOption("#appearance",theme);
    const box=p.locator("#coaPanel");
    assert.ok(await box.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Panel overflow at width "+width);
    if(output && width!==320){
      await p.locator("#coaMatrix").evaluate(el=>el.scrollIntoView({block:"center"}));
      await p.screenshot({path:path.resolve(output,"coa-"+width+"-"+theme+".png")});
    }
  }
  await p.setViewportSize({width:1470,height:980});
}
async function leadership(b){
  const p=await open(b);
  // Anchor the generator to the fiscal year used for the leadership figures.
  // Production examples otherwise move with the system date each October.
  if(await p.evaluate(()=>fiscalYearOfUTC(new Date())!==2027)) await p.clock.setFixedTime(new Date("2026-12-20T12:00:00Z"));
  const models=await p.evaluate(()=>buildReviewPackFromExample().scenarios);
  const refs=[];
  for(const label of ["Baseline","Aggressive","Conservative"]){
    const m=models.find(x=>x.name.endsWith(label));assert.ok(m,label);
    await p.setInputFiles("#packFile",{name:"scenario.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({
      type:"CASE_SCENARIO_PACKAGE",schemaVersion:1,scenario:{...m.payload,name:m.name}
    }))});
    await p.selectOption("#importMode","REPLACE");
    await p.click("#btnImportApply");
    await p.click("#tab-inputs");
    refs.push(await run(p));
    if(refs.length===1) await pin(p);
  }
  await show(p);
  await add(p,refs[1]);await add(p,refs[2]);
  await metadata(p);
  await p.fill("#coaBudget","200M");
  await p.fill("#coaTarget","80");
  await p.fill("#coaUnknown","Production capacity");
  assert.deepEqual(await values(p,"Minimum budget"),["$212,609,424.38","$204,283,864.71","$224,963,986.18"]);
  assert.deepEqual((await values(p,"Program ≥ 80%")).map(x=>x.match(/[\d,]+ \/ 20,000/)[0]),
    ["10,598 / 20,000","14,244 / 20,000","5,397 / 20,000"]);
  assert.ok((await values(p,"At minimum")).every(x=>x.includes("16,000 qualify")));
  assert.ok((await values(p,"One increment below")).every(x=>x.includes("15,999 qualify")));
  assert.ok((await values(p,"Production capacity")).every(x=>x.includes("Unknown")));
  assert.match(await p.innerText("#coaResults"),/Multiple inputs changed/);
  await p.fill("#coaBudget","215M");
  assert.deepEqual((await values(p,"Program ≥ 80%")).map(x=>x.match(/[\d,]+ \/ 20,000/)[0]),
    ["16,748 / 20,000","18,658 / 20,000","12,281 / 20,000"]);
  await p.selectOption("#coaYear","FY2027");
  assert.ok((await values(p,"FY2027 mean cap")).every(x=>x.includes("Unknown")));
  await p.fill("#coaCap","9M");
  assert.deepEqual((await values(p,"FY2027 mean cap")).map(x=>x.split("$")[0]),["Meets","Meets","Misses"]);
  await p.selectOption("#coaDisposition0","Shortlist");
  await p.click("#coaSave");
  assert.match(await p.innerText("#coaStatus"),/explain/);
  await p.fill("#coaReason0","The annual funding limit still needs review.");
  await p.click("#coaSave");
  await p.waitForSelector("#coaExport");
  await captures(p);
  await p.click("#coaRevise");
  await p.fill("#coaBudget","200M");
  assert.equal(await p.inputValue("#coaDisposition0"),"Open");
  await p.fill("#coaReason","Compare a second threshold.");
  await p.click("#coaSave");await p.waitForSelector("#coaExport");
  const pack=await archive(p);
  assert.equal(pack.revisions.length,2);assert.equal(pack.evidence.length,3);
  assert.deepEqual(pack.revisions.map(x=>x.terms.budget),[215e6,200e6]);
  assert.equal(pack.revisions[0].id,pack.revisions[1].parent);
  if(output) await fs.writeFile(path.resolve(output,"CASE-alternatives.json"),JSON.stringify(pack));
  await p.evaluate(()=>{state.settings.iterations=200; render();});
  for(let i=0;i<7;i++) await run(p);
  await p.reload();await welcome(p);await show(p);
  await p.waitForSelector("#coaExport");
  assert.equal(await p.locator("#coaHistory option").count(),2);
  assert.equal(await p.inputValue("#coaBudget"),"200000000");
  assert.equal(await p.inputValue("#compareBaselineSource"),refs[0].id);
  assert.ok(await p.evaluate(ids=>!state.runHistory.some(h=>ids.includes(h.runId)),refs.map(r=>r.id)));
  await p.click("#comparePinRun");
  await p.waitForFunction(()=>document.querySelector("#comparePinRun")?.textContent==="Pin baseline");
  await p.click("#comparePinRun");
  await p.waitForSelector("#coaRebase");
  assert.match(await p.innerText("#coaPanel"),/Stale comparison/);
  await p.click("#coaRebase");
  assert.equal(await p.inputValue("#coaDisposition0"),"Open");
  await p.fill("#coaReason","Use a new run as the baseline.");
  await p.click("#coaSave");await p.waitForSelector("#coaExport");
  const rebased=await archive(p);
  assert.deepEqual(rebased.revisions.slice(0,2),pack.revisions);
  assert.notEqual(rebased.revisions[2].base,pack.revisions[1].base);
  await p.close();
  const q=await open(b);await show(q);
  const bad=structuredClone(pack);bad.evidence.at(-1).run.summary.p80++;
  await restore(q,bad);
  await q.waitForFunction(()=>/integrity/i.test(document.querySelector("#coaStatus").textContent));
  assert.equal(await q.evaluate(async()=>(await caseReview.list()).length),0);
  const corrupt=structuredClone(pack);corrupt.revisions[0].reason="Unrecorded edit";
  await restore(q,corrupt);
  await q.waitForFunction(()=>/revision has changed/i.test(document.querySelector("#coaStatus").textContent));
  await restore(q,pack);
  await q.waitForSelector("#coaExport");
  assert.equal(await q.evaluate(()=>pinnedComparison()),null);
  assert.equal(await q.inputValue("#coaBudget"),"200000000");
  assert.deepEqual(await values(q,"P80 rank · lower first"),["#2","#1","#3"]);
  await q.selectOption("#coaHistory",pack.revisions[0].id);
  assert.equal(await q.inputValue("#coaBudget"),"215000000");
  await q.close();
  console.log("PASS three bundled scenarios, exact cent boundaries, FY constraints, rolling eviction, pin change, rebasing, export and recovery",refs.map(r=>r.id));
}

async function simple(b){
  const p=await open(b);
  await p.evaluate(()=>{
    state.lines=[{...newLine(),id:"A",name:"Bench labor",baseMode:"FORMULA",baseExpr:"RATE * (QTY - 2) * (QTY - 2)",dist:"DET",wbs:"1",
      start:"2026-10-01",end:"2027-09-30",phase:"PARTIAL_FISCAL",inflRule:"OFF",
      phasing:{type:"FLAT",start:"2026-10-01",end:"2027-09-30",fy:{}}},
      {...newLine(),id:"B",name:"Fixed",baseMode:"NUMBER",baseCost:25,dist:"DET",wbs:"2",inflRule:"OFF",
      start:"2026-10-01",end:"2027-09-30",phase:"PARTIAL_FISCAL",phasing:{type:"FLAT",start:"2026-10-01",end:"2027-09-30",fy:{}}}];
    state.settings={...defaultModelSettings(),iterations:200,seed:17,baseYearFY:2027,sampling:"MC"};
    state.wbsTemplateId="";
    state.vars=[newVar({id:"Q",name:"QTY",type:"SCALAR",unit:"COUNT",value:3,dist:"DET"}),
      newVar({id:"R",name:"RATE",type:"SCALAR",unit:"RATE",value:100,basis:"BY",dist:"DET"})];
    render();
  });
  const base=await run(p);await pin(p);
  await p.evaluate(()=>{state.settings.outputBasis="TY";render()});const ty=await run(p);
  await p.evaluate(()=>{state.settings.outputBasis="BY";state.settings.baseYearFY=2028;render()});const otherYear=await run(p);
  await p.evaluate(()=>{state.settings.baseYearFY=2027;state.settings.seed=18;render()});const last=await run(p);
  await show(p);
  await add(p,ty);await add(p,otherYear);await add(p,last);
  assert.deepEqual(await values(p,"P80 rank · lower first"),["#1","Excluded","Excluded","#1"]);
  assert.match(await p.innerText("#coaResults"),/Sampling changed/);
  await metadata(p);
  await p.click("#coaSave");
  assert.match(await p.innerText("#coaStatus"),/incompatible/);
  await p.click("#coaRemove1");await p.click("#coaRemove0");
  // Construct two synthetic records with authentic inputs. A digest alone
  // cannot establish that the resulting estimate is reasonable or comparable.
  const [changedMethod,unexplained]=await p.evaluate(async ref=>{
    const results=[];
    for(const mode of ["method","unexplained"]){
      const record=structuredClone(await caseReview.get(ref));
      record.run.meta.runId=crypto.randomUUID();
      if(mode==="method") record.run.meta.methodVersion="Alternate method fixture";
      else record.run.summary.p80+=1;
      caseReview.capture(record.run,[],{budget:125,percentile:80});
      results.push({ref:(await caseReview.list()).find(x=>x.run.meta.runId===record.run.meta.runId).id});
    }
    return results;
  },base.ref);
  await add(p,changedMethod);
  assert.match(await p.innerText("#coaResults"),/Statistical methods differ/);
  assert.deepEqual(await values(p,"P80 rank · lower first"),["#1","#1","Excluded"]);
  await p.click("#coaRemove1");
  await add(p,unexplained);
  assert.match(await p.innerText("#coaResults"),/Unexplained result change/);
  await p.click("#coaRemove1");
  await p.fill("#coaTarget","100.01");assert.equal(await p.locator("#coaMatrix").count(),0);
  await p.fill("#coaTarget","80");
  await p.fill("#coaStep","0");assert.equal(await p.locator("#coaMatrix").count(),0);
  await p.fill("#coaStep","10");
  await p.fill("#coaBudget","125");
  assert.deepEqual(await values(p,"Minimum budget"),["$130.00","$130.00"]);
  await p.fill("#coaStep",".01");
  await p.fill("#coaBudget","124.99");
  assert.ok((await values(p,"Program ≥ 80%")).every(x=>x.includes("Misses")));
  await p.selectOption("#coaYear","FY2027");
  await p.fill("#coaCap","100");
  await p.click("#coaProbe>summary");
  const test=async(field,start,end,step,seed="")=>{
    const option=p.locator("#coaParameter option").filter({hasText:field}).first();
    await p.selectOption("#coaParameter",await option.getAttribute("value"));
    await p.fill("#coaLow",String(start));await p.fill("#coaHigh",String(end));
    await p.fill("#coaSpacing",String(step));await p.fill("#coaRepeat",seed);
    await p.click("#coaTest");
    await p.waitForFunction(()=>/Range complete|warn/.test(document.querySelector("#coaStatus").textContent+document.querySelector("#coaStatus").className));
    assert.match(await p.innerText("#coaStatus"),/Range complete/);
    return p.locator("#coaRange tbody tr").evaluateAll(rows=>rows.map(r=>[...r.cells].map(c=>c.textContent)));
  };
  await p.fill("#coaLow","12.34");
  await p.click("#tab-inputs");await p.click("#tab-compare");
  assert.equal(await p.inputValue("#coaLow"),"12.34");
  const signature=await p.evaluate(()=>modelSignature(state));
  const qty=await test("QTY",0,4,1,"55");
  assert.deepEqual(qty.map(row=>row[2]).slice(0,5),["$425.00","$125.00","$25.00","$125.00","$425.00"]);
  assert.equal(qty.filter(row=>row[5].includes("crossing")).length,4);
  assert.match(await p.innerText("#coaSweepOutput"),/two seeds agree/);
  assert.deepEqual((await test("RATE",10,30,10)).map(row=>row[2]),["$35.00","$45.00","$55.00"]);
  assert.match(await p.innerText("#coaSweepOutput"),/No program crossing/);
  assert.deepEqual((await test("base cost",20,30,5)).map(row=>row[5]),["Meets","Misses · crossing","Misses"]);
  assert.deepEqual((await test("Fixed · delay",0,365,365)).map(row=>row[7]),["Misses","Meets"]);
  assert.equal(await p.evaluate(()=>modelSignature(state)),signature);
  assert.equal(await p.evaluate(()=>state.lastMeta.runId),last.id);
  await p.evaluate(()=>{document.querySelector("#coaTest").click();cancelSimulation(false);});
  await p.waitForFunction(()=>/cancel/i.test(document.querySelector("#coaStatus").textContent));
  assert.equal(await p.locator("#coaRange tbody tr").count(),2);
  await p.click("#coaSave");
  await p.waitForSelector("#coaExport");
  const saved=await archive(p);
  assert.equal(saved.revisions[0].base,base.ref);
  assert.equal(saved.revisions[0].sweep.source,last.ref);
  assert.deepEqual(saved.revisions[0].sweep.rows.map(row=>row.annual),[125,100]);
  const revision=saved.revisions[0].id;
  assert.deepEqual(await p.evaluate(id=>caseAlternatives.pivots(id),last.ref),[revision]);
  assert.equal(await p.evaluate(([v,id])=>caseAlternatives.pivot(v,id),[revision,base.ref]),null);
  const bound=await p.evaluate(([v,id])=>caseAlternatives.pivot(v,id),[revision,last.ref]);
  assert.equal(bound.recordId,last.ref);
  assert.deepEqual(bound.rows,saved.revisions[0].sweep.rows);
  assert.ok(!/reviewer|capacity|Fixed|Cost lead/.test(JSON.stringify(bound)));
  const ask=(revisionId,recordId)=>p.evaluate(async({revisionId,recordId})=>{
    const project=(await caseReview.get(recordId)).modelHash;
    const session=caseQuestions.session({recordId,project,enabled:true,purpose:"synthetic-review",role:"local-reviewer"});
    return session.ask("explainPivot",{revisionId});
  },{revisionId,recordId});
  const answer=await ask(revision,last.ref);
  assert.equal(answer.claims[0].sweepRevision,revision);
  assert.match(answer.claims[0].text,/No crossing/);
  assert.ok(answer.claims[0].evidence.every(source=>source.revision===last.ref));
  await assert.rejects(ask(revision,base.ref),/outside the selected review scope/);
  await p.click("#coaRevise");await p.fill("#coaBudget","100");
  assert.equal(await p.locator("#coaRange").count(),0);
  await p.click("#tab-inputs");
  await p.evaluate(()=>{state.vars[0].value=4;render();});
  await p.click("#tab-compare");
  await p.waitForFunction(()=>document.querySelector("#coaPanel").innerText.includes("Working inputs changed"));
  assert.equal(await p.inputValue("#coaBudget"),"100");
  assert.equal(await p.locator("#coaTest").count(),0);
  await p.evaluate(()=>{const saved=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
    if(k.includes("case_v5_alternatives"))throw new DOMException("Quota","QuotaExceededError");
    return saved.call(this,k,v);
  };});
  await p.fill("#coaReason","Try another amount.");
  await p.click("#coaSave");
  await p.waitForSelector("#coaExport");
  assert.match(await p.innerText("#coaStatus"),/memory only/);
  assert.equal((await archive(p)).revisions.length,2);
  await p.reload();await welcome(p);await show(p);
  await p.waitForSelector("#coaExport");
  assert.equal(await p.inputValue("#coaBudget"),"124.99");
  await p.evaluate(()=>clearAlternatives());
  assert.equal(await p.evaluate(()=>localStorage.getItem("case_v5_alternatives_v1:"+location.pathname)),null);
  await p.close();
  console.log("PASS basis, year, seed, ties, threshold bounds, nonmonotone quantity, rate, line cost, timing, cancellation, edits, quota and clear");
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||process.env.CASE_BROWSER||"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try{
    await simple(b);
    if(!process.env.CASE_QUICK) await leadership(b);
    assert.deepEqual(errors,[]);
  }finally{await b.close();}
})().catch(e=>{console.error(e,errors);process.exitCode=1;});
