// Run evidence is independent of editable scenarios, undo and the compact history.
// Retain sorted totals for exact, common-budget coverage even after a restart.
const runEvidence = (() => {
  const recent = new Map();
  let pin = null, candidateId = "", proposedId = "", storageNote = "", restored = false;
  const historyIds = () => (state.runHistory || []).map(row => row.runId).filter(Boolean).slice(-6);
  const changed = () => document.dispatchEvent(new Event("case:pin"));
  const isOpen = () => $("#desk-compare")?.getClientRects().length > 0;
  function snapshot({meta, summary, fy, totals}){
    return {
      meta, summary:{...summary}, fy:{keys:[...fy.keys], mean:[...fy.mean]},
      totals:totals?.length ? new Float64Array(totals) : null
    };
  }

  // The path keeps independent offline copies separate on file:// profiles.
  function open(){
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("case_run_evidence_v1:" + location.pathname, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("runs");
      request.onerror = request.onblocked = () => reject(new Error("Cannot open run evidence"));
      request.onsuccess = () => resolve(request.result);
    });
  }
  function transaction(db, mode, operation){
    return new Promise((resolve, reject) => {
      const tx = db.transaction("runs", mode);
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      operation(tx.objectStore("runs"));
    });
  }
  function storageFailed(){
    storageNote = "Run evidence could not be saved in this browser. Export this comparison before closing the page.";
    const status = $("#compareStorage");
    if(status) status.textContent = storageNote;
  }
  let ready;
  function restore(){
    if(ready) return ready;
    ready = open().then(async db => {
      await transaction(db,"readonly", store => {
        store.get("pin").onsuccess = e => {
          const saved = e.target.result;
          if(saved?.meta?.inputs && !pin) pin = saved;
        };
        for(const id of historyIds()){
          store.get(id).onsuccess = e => {
            const saved = e.target.result;
            if(saved?.meta?.inputs && !recent.has(id) && historyIds().includes(id)) recent.set(id,saved);
          };
        }
      });
      return db;
    }).catch(storageFailed).finally(() => {
      restored = true;
      const id=state.lastMeta?.runId, saved=recent.get(id);
      // Only join the two stores on an exact run, method and captured-input match.
      if(!lastResultsFull && !activeSimulation && id && saved?.meta?.runId===id &&
         saved.totals?.length===state.lastMeta.iterations && state.lastMeta.inputs &&
         state.lastMeta.methodVersion===saved.meta.methodVersion && state.lastFy &&
         modelSignature(saved.meta.inputs)===modelSignature(state.lastMeta.inputs) &&
         stableModelJSON(state.lastSummary)===stableModelJSON(saved.summary)){
        lastResultsFull={...getLastResultsForExport(),totals:Array.from(saved.totals),conv:saved.conv||null};
        refreshRunStamp();
        updateBudgetProbability();
        if(desk.active==="charts")renderDeskCharts();
      }
      if(isOpen()) renderComparison();
      if(pin) changed();
    });
    return ready;
  }
  function write(operation){
    return restore().then(db => db && storageAccess.canWrite() && transaction(db,"readwrite",operation)).catch(storageFailed);
  }
  function record(result){
    if(!result?.meta?.inputs || !result.meta.runId || !result.totals?.length || diagnosticChild) return;
    const saved = snapshot(result), id = saved.meta.runId;
    saved.conv=result.conv || null;
    recent.set(id,saved);
    candidateId = id;
    const keep = new Set(["pin", ...historyIds()]);
    for(const key of recent.keys()) if(!keep.has(key)) recent.delete(key);
    write(store => {
      store.put(saved,id);
      store.getAllKeys().onsuccess = e => {
        for(const key of e.target.result) if(!keep.has(key)) store.delete(key);
      };
    });
  }
  async function clear(){
    // Reset must report a denied or aborted clear, not skip it like an
    // optional background write. Wait for restore before purging its cache.
    const db = await restore();
    if(!db) throw new Error("Run evidence storage is unavailable.");
    await transaction(db,"readwrite",store=>{
      store.clear();
      store.count().onsuccess=e=>{ if(e.target.result!==0)store.transaction.abort(); };
    });
    pin = null;
    recent.clear();
    proposedId = candidateId = "";
    changed();
  }
  async function setPin(run){
    pin = run;
    proposedId = run?.meta.runId || "";
    const button = $("#comparePinRun");
    button.disabled = true;
    await write(store => run ? store.put(run,"pin") : store.delete("pin"));
    changed();
    // An IndexedDB write can finish between focusing another tab and pressing Enter.
    // Restore only a control we are replacing, never pull focus back from elsewhere.
    if(!isOpen()) return;
    const active = document.activeElement;
    const restoreId = active===document.body ? button.id :
      $("#runComparison")?.contains(active) ? active.id : "";
    renderComparison();
    if(restoreId) document.getElementById(restoreId)?.focus({preventScroll:true});
  }
  function choices(){
    const list = historyIds().reverse().map(id => recent.get(id)).filter(Boolean);
    // Pre-upgrade runs with a snapshot can still be compared. Coverage requires
    // the complete trial totals.
    if(state.lastMeta?.inputs && state.lastMeta.runId && state.lastSummary && state.lastFy &&
       !recent.has(state.lastMeta.runId) && state.lastMeta.runId !== pin?.meta.runId){
      list.push(snapshot({meta:state.lastMeta, summary:state.lastSummary, fy:state.lastFy}));
    }
    return list;
  }
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", () => { if(!diagnosticChild) restore(); },{once:true});
  }else queueMicrotask(() => { if(!diagnosticChild) restore(); });
  return {
    record, clear, choices, setPin,
    get pin(){return pin;}, get ready(){return restored;}, get note(){return storageNote;},
    get candidate(){return candidateId;}, set candidate(v){candidateId=v;},
    get proposed(){return proposedId;}, set proposed(v){proposedId=v;}
  };
})();
function pinnedComparison(){return runEvidence.pin;}
function recordComparison(res){runEvidence.record(res);}
function clearComparisonEvidence(){return runEvidence.clear();}

function runInputDifferences(a,b){
  const rows = [];
  const labels = {
    lines:"Line", vars:"Variable", settings:"Settings", inflationTables:"Index", model:"Model", order:"Order",
    baseCost:"Base cost", baseExpr:"Equation", baseMode:"Cost method", dist:"Distribution", appn:"Appropriation",
    lowPct:"Low %", highPct:"High %", byFY:"Input FY", unit:"Unit", wbs:"WBS", name:"Name", notes:"Notes",
    scheduleCase:"Schedule", riskEvents:"Risk register", layers:"Layers", costUnc:"Cost uncertainty",
    varUnc:"Variable uncertainty", riskReg:"Discrete risk", scheduleUnc:"Schedule uncertainty", corr:"Correlation",
    iterations:"Trials", seed:"Seed", sampling:"Sampling", outputBasis:"Output basis", baseYearFY:"Base FY",
    corrMode:"Correlation mode", corrRationale:"Correlation rationale", wbsTemplateId:"WBS template"
  };
  const label = key => Object.hasOwn(labels,key) ? labels[key] : key;
  function walk(path,x,y,depth=0){
    if(stableModelJSON(x) === stableModelJSON(y)) return;
    if(depth<5 && x && y && typeof x==="object" && typeof y==="object"){
      for(const key of new Set([...Object.keys(x),...Object.keys(y)])){
        walk(path+" · "+label(key),Object.hasOwn(x,key)?x[key]:null,Object.hasOwn(y,key)?y[key]:null,depth+1);
      }
    }else rows.push([path,x,y]);
  }
  for(const {scope,key,before,after,has,had} of comparisonChanges(a,b)){
    if(scope==="lines" || scope==="vars"){
      const ref = before || after;
      const name = [ref.wbs,ref.name || key].filter(Boolean).join(" ");
      if(!had || !has) rows.push([label(scope)+" · "+name, had?"Present":"Absent", has?"Present":"Absent"]);
      else walk(label(scope)+" · "+name,before,after);
    }else if(scope==="order") rows.push(["Order · "+label(key),before,after]);
    else walk(label(scope)+" · "+label(key),before,after);
  }
  return rows;
}

function runComparisonData(base,other,budget){
  const a=base.meta,b=other.meta;
  const changes=runInputDifferences(a.inputs,b.inputs);
  const warnings=[];
  const termsMatch=["units","outputBasis","baseYearFY"].every(key => a[key]!=null && a[key]===b[key]);
  const methodsMatch=!!a.methodVersion && a.methodVersion===b.methodVersion && a.quantileConvention===b.quantileConvention;
  const comparable=termsMatch && methodsMatch;
  if(!termsMatch) warnings.push("Units, dollar basis or base FY differ or are missing. Match those settings to see deltas.");
  if(!methodsMatch) warnings.push("Statistical methods differ or are unknown. Rerun both scenarios with the same engine to see deltas.");
  if(["seed","sampling","iterations"].some(key => a[key]!==b[key])){
    warnings.push("Sampling changed. Match seed, method and trial count to isolate the effect of edits.");
  }
  if(changes.length>1) warnings.push("Multiple inputs changed. The difference cannot be attributed to any single edit.");
  if(!base.totals || !other.totals) warnings.push("Trial totals are missing for an older run. Rerun that scenario to see budget coverage.");
  const coverage = run => Number.isFinite(budget) && run.totals?.length ? upperBound(run.totals,budget) : null;
  const covered=[coverage(base),coverage(other)];
  const delta=(x,y)=>comparable && Number.isFinite(x) && Number.isFinite(y) ? y-x : null;
  const row=(label,x,y)=>[label,x,y,delta(x,y)];
  const metrics=[["Point estimate","pe"],["Mean","mean"],["P50","p50"],["P80","p80"],["P90","p90"]]
    .map(([label,key])=>row(label,base.summary[key],other.summary[key]));
  metrics.push(row("Budget coverage", ...[base,other].map((r,i)=>covered[i]===null ? null : covered[i]/r.totals.length)));
  const annual=run=>new Map(run.fy.keys.map((key,i)=>[key,run.fy.mean[i]]));
  const yearsA=annual(base),yearsB=annual(other);
  const years=Array.from(new Set([...yearsA.keys(), ...yearsB.keys()])).sort();
  const fiscal=years.map(fy=>row(fy,yearsA.get(fy)??null,yearsB.get(fy)??null));
  const describe=m=>m.inputs.workspaceIdentity?.name || m.inputs.provenance?.packageName || "Working estimate";
  const correlation=m=>!m.layers?.corr ? "Off" : m.corrMode==="GROUPS" ?
    "Groups · A "+m.rhoA+" / B "+m.rhoB+" / C "+m.rhoC : "Global · "+m.rho;
  const facts=[
    ["Scenario",describe(a),describe(b)],["Run ID",a.runId,b.runId],["Completed",a.ranAt,b.ranAt],
    ["Inputs",a.modelFingerprint,b.modelFingerprint],["Units",a.units,b.units],["Dollar basis",a.outputBasis,b.outputBasis],
    ["Base FY",a.baseYearFY,b.baseYearFY],["Trials",a.iterations,b.iterations],["Sampling",a.sampling,b.sampling],
    ["Seed",a.seed,b.seed],["Layers",layersLabel(a.layers),layersLabel(b.layers)],
    ["Latent correlation",correlation(a),correlation(b)],
    ["Schema",a.modelSchema,b.modelSchema],
    ["Engine",a.engineVersion,b.engineVersion],["Method",a.methodVersion,b.methodVersion],
    ["Percentiles",a.quantileConvention,b.quantileConvention]
  ];
  return {budget, covered, comparable, warnings, metrics, fiscal, changes, facts};
}

function downloadComparison(data,base,other,csv){
  const filename="CASE_"+base.meta.runId.slice(0,8)+"_vs_"+other.meta.runId.slice(0,8);
  if(!csv){
    const evidence=({meta,summary,fy})=>({meta,summary,fy});
    const report={format:"CASE Run Comparison",version:1, exportedAt:new Date().toISOString(),
      baseline:evidence(base), candidate:evidence(other), delta:"candidate minus baseline", coverageUnit:"fraction",
      columns:["Measure","Baseline","Candidate","Delta where comparable"],...data};
    downloadTextFile(JSON.stringify(report,null,2),filename+".json","application/json;charset=utf-8");
    return;
  }
  const rows=[["Section","Measure","Baseline","Candidate","Delta","Unit"]];
  const unit=base.meta.units===other.meta.units ? base.meta.units : "See run settings";
  for(const [name,x,y] of data.facts) rows.push(["Run settings",name,x,y,null,null]);
  rows.push(["Funding","Common budget",data.budget,data.budget,null,unit]);
  rows.push(["Funding","Covered trials",...data.covered,null,"Trials"]);
  for(const values of data.metrics) rows.push(["Program",...values,values[0]==="Budget coverage"?"Fraction":unit]);
  for(const values of data.fiscal) rows.push(["FY mean",...values,unit]);
  for(const values of data.changes) rows.push(["Changed input",...values,null,null]);
  for(const note of data.warnings) rows.push(["Caution",note,null,null,null,null]);
  const safe=value=>csvSafe(value!=null && typeof value==="object" ? JSON.stringify(value) : value);
  downloadTextFile("\uFEFF"+rows.map(row=>row.map(safe).join(",")).join("\r\n"),filename+".csv");
}

function renderComparison(){
  const pane=$("#desk-compare");
  if(!pane) return;
  const create=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text!==undefined) el.textContent=text;
    if(cls) el.className=cls;
    return el;
  };
  const control=(id,label,action)=>{
    const el=create("button",label,"btn sm");
    el.type="button";
    el.id=id;
    el.onclick=action;
    return el;
  };
  const box=$("#runComparison") || create("div");
  if(!box.id){box.id="runComparison";pane.prepend(box);}
  const host=$("#caseAlternatives") || create("div");
  if(!host.id){host.id="caseAlternatives";box.before(host);}
  renderAlternatives(host);
  const expanded=box.querySelector("details")?.open;
  const heading=create("div",undefined,"pair-head");
  heading.append(create("h2","Compare completed runs"));
  const status=create("p",runEvidence.note,"pair-storage");
  status.id="compareStorage";
  status.setAttribute("role","status");
  box.replaceChildren(heading,status);
  const pin=runEvidence.pin;
  const list=runEvidence.choices();
  if(!runEvidence.ready || (!pin && !list.length)){
    box.append(create("p",runEvidence.ready ? "Run an estimate, pin it as the baseline, then edit and rerun to measure the change." : "Opening run evidence…"));
    return;
  }
  const get=(id,items)=>items.find(item=>item.meta.runId===id) || items[0];
  const candidates=list.filter(run=>run.meta.runId!==pin?.meta.runId);
  const base=pin || get(runEvidence.proposed || list[1]?.meta.runId,list);
  const other=get(runEvidence.candidate,candidates);
  const selector=(title,id,options,selected,onChange)=>{
    const block=create("div",undefined,"pair-choice");
    const label=create("label",title);
    label.htmlFor=id;
    block.append(label);
    if(!selected){
      label.removeAttribute("for");
      block.append(create("p","Edit the estimate and run again to compare it with the baseline."));
      return block;
    }
    const select=create("select");
    select.id=id;
    for(const {meta:m} of options){
      const shortId=m.runId.slice(0,8);
      const name=m.inputs.workspaceIdentity?.name || m.inputs.provenance?.packageName || "Working estimate";
      select.add(new Option(shortId+" · "+name+" · "+m.ranAt,m.runId));
    }
    const m=selected.meta;
    select.value=m.runId;
    select.title=m.runId;
    select.disabled=!onChange;
    if(onChange) select.onchange=()=>{
      onChange(select.value);
      renderComparison();
      $("#"+id)?.focus({preventScroll:true});
    };
    const caption=[m.units,m.outputBasis,"Base FY"+m.baseYearFY,m.iterations.toLocaleString("en-US")+" "+m.sampling,"Seed "+m.seed].join(" · ");
    block.append(select,create("small",caption));
    return block;
  };
  const controls=create("div",undefined,"pair-controls");
  const pinAction=control("comparePinRun",pin?"Unpin":"Pin baseline",()=>runEvidence.setPin(pin?null:base));
  if(!pin) pinAction.classList.add("primary");
  const from=selector(pin?"Pinned baseline":"Baseline run","compareBaselineSource",
    pin?[pin]:list,base,pin?null:id=>runEvidence.proposed=id);
  from.append(pinAction);
  controls.append(from);
  box.append(controls);
  if(!pin){
    controls.append(create("p","Pin a completed run to keep its inputs and results when the six most recent runs roll over."));
    return;
  }
  controls.append(selector("Candidate","compareCandidate",candidates,other,id=>runEvidence.candidate=id));
  if(!other) return;

  const input=readMoneyInput($("#inBudget"));
  const budget=Number.isFinite(input) && input>=0 ? input : null;
  const data=runComparisonData(base,other,budget);
  heading.append(control("compareCsv","Export CSV",()=>downloadComparison(data,base,other,true)),
    control("compareDownload","Evidence JSON",()=>downloadComparison(data,base,other,false)));
  const notice=create("p","CSV includes settings and changed inputs. Evidence JSON includes both models, including notes. Review both files before sharing.","pair-storage");
  notice.id="comparisonDisclosure";
  for(const button of heading.querySelectorAll("button")) button.setAttribute("aria-describedby",notice.id);
  heading.after(notice);
  const summary=create("div",undefined,"pair-summary");
  summary.append(create("span",data.comparable ? "Change = candidate − baseline" : "Deltas unavailable"),
    control("compareBudget",budget===null?"Set shared budget":"Budget "+decisionMoney(budget),()=>deskOpen("inBudget")));
  box.append(summary);
  if(data.warnings.length){
    const caution=create("div",undefined,"pair-caution");
    caution.setAttribute("role","status");
    caution.append(create("strong","Review before briefing"));
    for(const message of data.warnings) caution.append(create("p",message));
    box.append(caution);
  }
  function table(title,rows,numeric=false){
    const wrap=create("div",undefined,"pair-scroll");
    wrap.tabIndex=0;
    wrap.setAttribute("role","region");
    wrap.setAttribute("aria-label",title);
    const table=create("table",undefined,numeric?"pair-numbers":"pair-text");
    const header=table.createTHead().insertRow();
    for(const text of [title,"Baseline","Candidate",...(numeric?["Change"]:[])]){
      const th=create("th",text);
      th.scope="col";
      header.append(th);
    }
    const body=table.createTBody();
    for(const [name,...values] of rows){
      const tr=body.insertRow();
      const label=create("th",name);
      label.scope="row";
      tr.append(label);
      values.forEach((v,i)=>{
        const td=tr.insertCell();
        if(v==null) td.textContent="—";
        else if(numeric){
          const sign=i===2 && v>0 ? "+" : "";
          const money=decisionMoney(Math.abs(v)<0.005 ? 0 : v);
          td.textContent=sign+(name==="Budget coverage" ? (100*v).toFixed(4)+(i===2?" pp":"%") : money);
          td.title=String(v);
          if(name==="Budget coverage" && i<2){
            td.append(create("small",data.covered[i].toLocaleString("en-US")+" / "+[base,other][i].totals.length.toLocaleString("en-US")));
          }
        }else td.textContent=typeof v==="object" ? JSON.stringify(v) : typeof v==="boolean" ? (v?"On":"Off") : v===""?"(blank)":String(v);
      });
    }
    wrap.append(table);
    return wrap;
  }
  const amounts=create("div",undefined,"pair-grid");
  amounts.append(table("Program",data.metrics,true),table("FY mean",data.fiscal,true));
  box.append(amounts,create("small","Coverage counts trials at or below the same budget. Changes are in percentage points (pp). A dash indicates missing or incomparable data."));
  if(data.changes.length){
    box.append(table("Changed inputs ("+data.changes.length+")",data.changes.slice(0,250)));
    if(data.changes.length>250) box.append(create("small","Showing 250 changes. Both exports include the full list."));
  }else box.append(create("p","The captured model inputs and settings match."));
  const facts=create("details");
  facts.open=!!expanded;
  facts.append(create("summary","Run settings and provenance"),table("Run settings",data.facts));
  box.append(facts);
}
