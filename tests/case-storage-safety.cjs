// Normal browser actions in fresh profiles. CASE_HTML can point to a temporary build.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const http = require("node:http");
const {pathToFileURL} = require("node:url");
const {chromium} = require("playwright");
const entry = path.resolve(process.env.CASE_HTML || path.resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html"));
const click = (p,selector)=>p.locator(selector).click();
async function open(context,url){
  const p = await context.newPage();
  await p.goto(url);
  await p.waitForSelector("#desk");
  return p;
}
const first = p=>p.locator("#linesTbody [data-k=name]").first();
async function edit(p,name){
  await first(p).fill(name);
  await first(p).press("Tab");
}
async function diagnostics(p){
  await click(p,"#tab-checks");
  for(const id of ["#desk-developer","#diagCard"]){
    if(!await p.locator(id).evaluate(el=>el.open)) await click(p,id+">summary");
  }
}
async function respond(p,selector,accept){
  let dialog;
  p.once("dialog",async d=>{
    dialog = d.message();
    if(accept) await d.accept(typeof accept==="string" ? accept : undefined);
    else await d.dismiss();
  });
  await click(p,selector);
  assert.ok(dialog,"Expected a native prompt or confirmation");
  return dialog;
}
async function reset(p){
  const [text] = await Promise.all([respond(p,"#btnDiagReset",true),p.waitForEvent("load")]);
  assert.match(text,/pinned runs/);
  await p.waitForSelector("#desk");
  await p.waitForFunction(()=>runEvidence.ready);
}
const persisted = p=>p.evaluate(()=>JSON.parse(localStorage.getItem("case_v4_0_state"))?.lines[0]?.name);
const countEvidence = p=>p.evaluate(()=>new Promise((resolve,reject)=>{
  const request=indexedDB.open("case_run_evidence_v1:"+location.pathname);
  request.onsuccess=()=>{
    const db=request.result;
    const count=db.transaction("runs").objectStore("runs").count();
    count.onsuccess=()=>{ db.close(); resolve(count.result); };
    count.onerror=()=>reject(count.error);
  };
  request.onerror=()=>reject(request.error);
}));
async function exercise(browser,url,offline){
  const context = await browser.newContext({offline,reducedMotion:"reduce",viewport:{width:1280,height:840}});
  const errors=[];
  context.on("page",p=>p.on("pageerror",e=>errors.push(e.message)));
  context.setDefaultTimeout(12000);
  try{
    const p=await open(context,url);
    const original=await first(p).inputValue();
    const q=await open(context,url);
    await edit(p,"Fictional A");
    await q.locator("#storageRecovery").waitFor();
    assert.match(await q.locator("#storageNotice").innerText(),/Saving paused/);
    await edit(q,"Fictional B");
    assert.equal(await persisted(p),"Fictional A");
    const [d]=await Promise.all([q.waitForEvent("download"),click(q,"#btnStorageRecovery")]);
    const saved=JSON.parse(await fs.readFile(await d.path(),"utf8"));
    assert.equal(saved.scenario.lines[0].name,"Fictional B");
    await p.reload();
    await p.waitForSelector("#desk");
    assert.equal(await first(p).inputValue(),"Fictional A");
    await q.close();

    await click(p,"#deskScenario");
    await respond(p,"#btnScenarioSaveAs","Synthetic named model");
    const named=await p.evaluate(()=>localStorage.getItem("case_v4_0_scenarios"));
    assert.ok(named.includes("Synthetic named model"));
    await click(p,"#deskBasis");
    await respond(p,"#btnReset",false);
    assert.equal(await persisted(p),"Fictional A");
    await click(p,"#btnRun");
    await p.waitForFunction(()=>diag.lastRunOk===true);
    await click(p,"#tab-compare");
    await click(p,"#comparePinRun");
    await p.waitForFunction(()=>document.querySelector("#comparePinRun")?.textContent==="Unpin");
    assert.equal(await countEvidence(p),2);
    await diagnostics(p);
    assert.match(await respond(p,"#btnDiagReset",false),/cannot be undone/);
    assert.equal(await persisted(p),"Fictional A");
    assert.equal(await countEvidence(p),2);
    await p.evaluate(()=>{
      localStorage.setItem("test-unrelated","retained");
      localStorage.setItem("case_v460_welcome_seen","1");
      sessionStorage.setItem("case_v460_welcome_skip_once","1");
    });
    // A denied IndexedDB transaction must leave the scenario library intact.
    await p.evaluate(()=>{
      window.realClear=IDBObjectStore.prototype.clear;
      IDBObjectStore.prototype.clear=function(){ this.transaction.abort(); };
    });
    await respond(p,"#btnDiagReset",true);
    await p.waitForFunction(()=>document.querySelector("#storageNotice").textContent.includes("Reset incomplete"));
    assert.equal(await persisted(p),"Fictional A");
    assert.equal(await countEvidence(p),2);
    await p.evaluate(()=>{ IDBObjectStore.prototype.clear=window.realClear; });
    const spectator=await open(context,url);
    assert.equal(await first(spectator).inputValue(),"Fictional A");
    await click(spectator,"#linesTbody tr:first-child [data-act=trace]");
    await Promise.all([spectator.waitForEvent("load"),reset(p)]);
    await spectator.waitForSelector("#desk");
    assert.equal(await first(spectator).inputValue(),original);
    assert.equal(await spectator.locator("#estimateInspector").isVisible(),false);
    await spectator.locator("#storageRecovery").waitFor();
    await spectator.close();
    assert.equal(await first(p).inputValue(),original);
    assert.equal(await countEvidence(p),0);
    assert.equal(await p.locator("#storageRecovery").isVisible(),false);
    await click(p,"#btnAddRow");
    await p.reload();
    await p.waitForSelector("#desk");
    const cleared=await p.evaluate(()=>({
      storage:JSON.stringify(localStorage),
      unrelated:localStorage.getItem("test-unrelated"),
      seen:localStorage.getItem("case_v460_welcome_seen"),
      skip:sessionStorage.getItem("case_v460_welcome_skip_once"),
      pinned:!!pinnedComparison(), runs:state.runHistory?.length||0
    }));
    assert.doesNotMatch(cleared.storage,/Fictional A|Synthetic named model/);
    assert.deepEqual([cleared.unrelated,cleared.seen,cleared.skip,cleared.pinned,cleared.runs],["retained",null,null,false,0]);
    // A historical working copy is still readable and is removed only on consent.
    await p.evaluate(()=>{
      const x=JSON.parse(localStorage.getItem("case_v4_0_state"));
      x.lines[0].name="Historical fixture";
      localStorage.setItem("costtool_v1_0_state",JSON.stringify(x));
      localStorage.removeItem("case_v4_0_state");
    });
    await p.reload(); await p.waitForSelector("#desk");
    assert.equal(await first(p).inputValue(),"Historical fixture");
    await diagnostics(p);
    await reset(p);
    assert.equal(await p.evaluate(()=>localStorage.getItem("costtool_v1_0_state")),null);
    assert.equal(await first(p).inputValue(),original);
    assert.deepEqual(errors,[]);
    console.log(offline?"Offline":"Loopback","PASS concurrent edits, recovery, reset confirmation, failed clear, successful purge, legacy and unrelated storage.");
  }finally{ await context.close(); }
}
async function main(){
  const html=await fs.readFile(entry);
  const server=http.createServer((req,res)=>{
    if(req.url!=="/case.html") return res.writeHead(404).end();
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});res.end(html);
  });
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try{
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    const url="http://127.0.0.1:"+server.address().port+"/case.html";
    await exercise(browser,url,false);
    await exercise(browser,pathToFileURL(entry).href,true);
    const fallback=await browser.newContext({reducedMotion:"reduce"});
    await fallback.addInitScript(()=>Object.defineProperty(navigator,"locks",{value:undefined}));
    const a=await open(fallback,url), b=await open(fallback,url);
    await edit(a,"Earlier copy");
    await edit(b,"Later change");
    assert.equal(await persisted(a),"Earlier copy");
    await b.locator("#storageRecovery").waitFor();
    console.log("PASS stale snapshot guard without Web Locks",browser.version());
  }finally{ await browser.close(); server.close(); }
}
main().catch(e=>{ console.error(e); process.exitCode=1; });
