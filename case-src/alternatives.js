// A set is a sequence of immutable decision revisions. Each member references
// the same frozen evidence as Diagnostics. Nothing here restores a working model.
const caseAlternatives = (() => {
  const key = "case_v5_alternatives_v1:" + location.pathname;
  const archiveLimit = 32 * 1024 * 1024;
  const maxMoney = 1e13;
  const statuses = ["Open","Shortlist","Prefer","Set aside"];
  const digest = async value => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(stableModelJSON(value)))), b=>b.toString(16).padStart(2,"0")).join("");
  const hash = value=>typeof value==="string" && /^[a-f0-9]{64}$/.test(value);
  const tidy = (v,n,allowEmpty=false)=>typeof v==="string" && v.length<=n && (allowEmpty || v.trim().length>0);
  const validMoney = x=>Number.isFinite(x) && x>=0 && x<=maxMoney && Math.round(x*100)/100===x;
  const validTerms = t=>t && validMoney(t.budget) && validMoney(t.increment) && t.increment>0 &&
    Number.isFinite(t.target) && t.target>0 && t.target<=1 && Math.round(t.target*1e8)/1e8===t.target &&
    (t.year==="" || /^FY\d{4}$/.test(t.year)) && (t.cap===null || validMoney(t.cap)) && tidy(t.unknown,120,true);
  const sources = revision=>[revision.base,...revision.members.map(m=>m.ref)];
  const requireThat = (test,message="Invalid decision history. Check the file and version.")=>{if(!test) throw Error(message);};
  const distinct = rows=>rows.length===new Set(rows).size;
  const name = r=>String(r.run.meta.inputs.workspaceIdentity?.name || r.run.meta.inputs.provenance?.packageName || "Working estimate")
    .replace(/^Example \(Full Program LCC\): RAVENSHIELD Avionics Upgrade \(fictional\)/,"RAVENSHIELD");
  const title = r=>name(r)+" · "+r.run.meta.runId.slice(0,8);
  const runId = r=>r.run.meta.runId;
  const fmtTime = date=>new Date(date).toLocaleString("en-US");
  const money = n=>Number.isFinite(n)?decisionMoney(n):"—";
  const status = v=>v==null?"Unknown":v?"Meets":"Misses";
  const percent = n=>Number((100*n).toFixed(8))+"%";
  const layerText = m=>layersLabel(m.layers);
  const short = s=>s.slice(0,8);
  const lookup = ref=>records.get(ref);
  const checkId = value=>typeof value==="string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
  // Bound the schema as well as file size. Never round-trip unrecognized reviewer fields.
  const keys = (obj,allowed)=>obj && typeof obj==="object" && !Array.isArray(obj) &&
    Object.keys(obj).length===allowed.length && allowed.every(k=>Object.hasOwn(obj,k));
  let history=[], records=new Map(), draft=null, current=null, loaded=false, dirty=false;
  let section, area, note, generation=0, loadFailed=false, unsaved=false, busy=false, sweepJob=null;
  let refreshPending=false, lastRaw=null;
  const probeInputs=new Map();

  function validateSweep(s,refs){
    if(s===null) return;
    requireThat(keys(s,["source","path","input","units","start","step","size","seeds","trials","rows"]) &&
      refs.includes(s.source) && tidy(s.input,200) && tidy(s.path,300) &&
      ["USD","COUNT","RATE","days"].includes(s.units) && validMoney(s.start) && validMoney(s.step) && s.step>0 &&
      Number.isInteger(s.size) && s.size>=2 && s.size<=9 && Array.isArray(s.seeds) && [1,2].includes(s.seeds.length) &&
      s.seeds.every(x=>Number.isInteger(x) && x>=0 && x<=999999999) && distinct(s.seeds) &&
      Number.isInteger(s.trials) && s.trials>=200 && s.trials<=200000 && Array.isArray(s.rows) &&
      s.rows.length===s.seeds.length*s.size && s.rows.every((r,i)=>keys(r,["seed","value","count","required","mean","p80","annual"]) &&
        Number.isInteger(r.count) && r.count>=0 && r.count<=s.trials && Number.isInteger(r.required) &&
        validMoney(r.value) && r.required>=1 && r.required<=s.trials && Number.isFinite(r.mean) && r.mean>=0 && Number.isFinite(r.p80) && r.p80>=0 &&
        (r.annual===null || Number.isFinite(r.annual)) && r.seed===s.seeds[Math.floor(i/s.size)] &&
        r.value===(Math.round(s.start*100)+(i%s.size)*Math.round(s.step*100))/100));
  }
  function boundSweep(r,source){
    const s=r.sweep,t=r.terms;
    if(!s || !source || source.id!==s.source || s.trials!==source.run.meta.iterations ||
        s.seeds[0]!==source.run.meta.seed || !sweepFields(source.run.meta.inputs).some(f=>f.path===s.path && f.units===s.units)) return false;
    const required=caseVerify.coverage(source.run.totals,t.budget,t.target,t.increment).required;
    return s.rows.every(x=>x.required===required && (x.annual===null || t.year && x.annual>=0));
  }
  async function checkHistory(list){
    requireThat(Array.isArray(list) && list.length<=64 && distinct(list.map(r=>r.id)));
    const seen=new Map();
    for(const r of list){
      const {id,...body}=r;
      requireThat(keys(r,["id","version","set","parent","revision","base","members","owner","intent","reason","terms","sweep","created"]) &&
        keys(r.terms,["budget","target","increment","year","cap","unknown"]) &&
        r.version===1 && hash(id) && checkId(r.set) && tidy(r.created,32) && Number.isFinite(Date.parse(r.created)) &&
        tidy(r.owner,80) && tidy(r.intent,120) && tidy(r.reason,500) && validTerms(r.terms) && Array.isArray(r.members) &&
        r.members.length>=1 && r.members.length<=8 && r.members.every(m=>keys(m,["key","ref","intent","disposition","reason"]) &&
          checkId(m.key) && tidy(m.intent,120) &&
          statuses.includes(m.disposition) && tidy(m.reason,240,m.disposition==="Open")) &&
        distinct(r.members.map(m=>m.key)) && sources(r).every(hash) && distinct(sources(r)));
      const parent=seen.get(r.parent);
      requireThat(r.parent===null ? r.revision===1 : parent && parent.set===r.set && r.revision===parent.revision+1);
      validateSweep(r.sweep,sources(r));
      requireThat(await digest(body)===id,"A decision revision has changed. Recover a clean copy.");
      seen.set(id,r);
    }
  }
  function lineage(r){
    const rows=[];
    while(r){ rows.unshift(r); r=history.find(x=>x.id===r.parent); }
    return rows;
  }
  function report(message="",warning=false){
    note.textContent=message;
    note.classList.toggle("coa-warn",warning);
  }
  function keep(list){
    history=list;
    try{
      const raw=JSON.stringify(list);
      requireThat(!loadFailed && localStorage.getItem(key)===lastRaw && storageAccess.write(key,raw));
      lastRaw=raw;
      unsaved=false;
    }catch{unsaved=true;}
  }
  function cancel(){ sweepJob?.abort(); }
  function clear(){
    cancel();
    generation++;
    localStorage.removeItem(key);
    requireThat(localStorage.getItem(key)===null,"Decision history remains in storage.");
    history=[]; records.clear(); probeInputs.clear(); current=draft=null; loaded=false; lastRaw=null;
  }
  async function exportSet(){
    const revisions=lineage(current);
    const refs=[...new Set(revisions.flatMap(sources))];
    requireThat(refs.length<=32,"This chain contains more than 32 records. Export the individual Diagnostic records.");
    const evidence=refs.map(lookup);
    requireThat(evidence.every(Boolean),"Restore missing run evidence before exporting this history.");
    const file=JSON.stringify({format:"CASE alternatives",version:1,revisions,evidence});
    requireThat(new Blob([file]).size<=archiveLimit,"This set exceeds 32 MiB. Export the individual Diagnostic records.");
    downloadTextFile(file,"CASE-alternatives-r"+current.revision+"-"+short(current.id)+".json","application/json");
    report("Export includes models, trial totals, reviewer text and the complete chain of parent decisions.");
  }
  async function importSet(file){
    if(!file) return;
    requireThat(file.size<=archiveLimit,"Choose a CASE alternatives JSON file under 32 MiB.");
    const obj=JSON.parse(await file.text());
    checkImportData(obj);
    requireThat(keys(obj,["format","version","revisions","evidence"]) && obj.format==="CASE alternatives" && obj.version===1 &&
      Array.isArray(obj.evidence) && obj.evidence.length<=32 && obj.revisions?.length>0);
    await checkHistory(obj.revisions);
    const refs=new Set(obj.revisions.flatMap(sources));
    requireThat(obj.revisions.every((r,i)=>!i || r.parent===obj.revisions[i-1].id) && refs.size===obj.evidence.length &&
      obj.evidence.every(e=>refs.has(e?.id)) && distinct(obj.evidence.map(e=>e.id)));
    const verified=new Map();
    for(const item of obj.evidence){
      const record=await caseReview.validate(item);
      verified.set(record.id,record);
    }
    for(const r of obj.revisions){
      if(r.sweep) requireThat(boundSweep(r,verified.get(r.sweep.source)),"The recorded range does not match its source run.");
      requireThat(distinct(sources(r).map(id=>runId(verified.get(id)))),"Duplicate run in one revision.");
      requireThat(r.members.every(m=>pair(verified.get(r.base),verified.get(m.ref)).comparable),
        "This archive includes incompatible run settings.");
    }
    const next=history.concat(obj.revisions.filter(r=>!history.some(old=>old.id===r.id)));
    requireThat(next.length<=64,"Decision history is full. Use a separate browser profile to open this file.");
    await caseReview.importMany([...verified.values()]);
    for(const [id,r] of verified) records.set(id,r);
    keep(next);
    openRevision(obj.revisions.at(-1));
    report("Opened saved decisions. Working inputs and the pinned baseline are unchanged.");
  }

  // Never anchor on a label or a short display fingerprint.
  function pinned(){
    const pin=pinnedComparison();
    if(!pin) return null;
    return [lookup((draft||current)?.base),...records.values()].filter(Boolean).find(({run})=>run.meta.runId===pin.meta.runId &&
      run.meta.methodVersion===pin.meta.methodVersion && modelSignature(run.meta.inputs)===modelSignature(pin.meta.inputs) &&
      stableModelJSON(run.summary)===stableModelJSON(pin.summary) && run.totals.length===pin.totals?.length &&
      run.totals.every((v,i)=>v===pin.totals[i]));
  }
  function start(base){
    const {budget,target,increment}=base.decision;
    draft={version:1,set:crypto.randomUUID(),parent:null,revision:1,base:base.id,members:[],owner:"",intent:"",reason:"",
      terms:{budget:validMoney(budget)?budget:null,target:target||0.8,increment:increment||0.01,year:"",cap:null,unknown:""},sweep:null};
    current=null; dirty=false;
  }
  function openRevision(row){
    current=row; draft=null; dirty=false; draw();
  }
  function revise(base){
    const {id,created,...body}=structuredClone(current);
    draft={...body,parent:id,revision:body.revision+1,reason:""};
    current=null; dirty=true;
    if(base) rebase(base);
    else draw("coaReason");
  }
  function rebase(base){
    draft.base=base.id;
    draft.members=draft.members.filter(m=>runId(lookup(m.ref))!==runId(base)).map(m=>({...m,disposition:"Open",reason:""}));
    draft.sweep=null; dirty=true; draw("coaReason");
    report("Review the baseline differences, constraints and dispositions, then save a new revision. Any member matching the new baseline was removed.");
  }
  function discard(){ return !dirty || confirm("Discard unsaved changes to this comparison?"); }
  async function save(){
    requireThat(draft && pinned()?.id===draft.base,"The pinned run changed. Rebase before saving.");
    requireThat(tidy(draft.owner,80) && tidy(draft.intent,120) && tidy(draft.reason,500),"Enter a review owner, objective and revision rationale.");
    requireThat(validTerms(draft.terms),"Correct the decision thresholds before saving.");
    requireThat(draft.members.length,"Add at least one other run.");
    requireThat(draft.members.every(m=>m.intent.trim() && (m.disposition==="Open" || m.reason.trim())),
      "Enter the intent for each option and explain any disposition.");
    requireThat(describe(draft).every(row=>row.comparable),"Remove incompatible runs or rerun them on the same basis.");
    requireThat(history.length<64,"This profile contains 64 saved decisions. Export and reopen the set in a clean profile.");
    const revision={...structuredClone(draft),created:new Date().toISOString()};
    revision.id=await digest(revision);
    const next=[...history,revision];
    await checkHistory(next);
    requireThat(pinned()?.id===revision.base,"Baseline changed during save. Review the comparison.");
    keep(next);
    openRevision(revision);
    report(unsaved ? "Saved in memory only. Export this set before closing." : "Revision "+revision.revision+" saved. Previous decisions remain available.",unsaved);
  }
  // A pair's input differences, method checks and cost metrics are invariant
  // when someone types a new budget. Compute decision counts separately.
  const pairs=new WeakMap();
  function pair(a,b){
    if(!pairs.has(a)) pairs.set(a,new WeakMap());
    const cache=pairs.get(a);
    if(!cache.has(b)) cache.set(b,runComparisonData(a.run,b.run,null));
    return cache.get(b);
  }
  function describe(r){
    const baseline=lookup(r.base), t=r.terms;
    const rows=sources(r).map((ref,i)=>{
      const record=lookup(ref), {run}=record;
      const data=pair(baseline,record);
      const coverage=data.comparable ? caseVerify.coverage(run.totals,t.budget,t.target,t.increment) : null;
      const annual=run.fy.mean[run.fy.keys.indexOf(t.year)];
      const annualPass=data.comparable && Number.isFinite(annual) && t.cap!==null ? annual<=t.cap : null;
      const warnings=[...data.warnings];
      if(i && data.comparable && !data.changes.length && (data.metrics.concat(data.fiscal).some(([,a,b])=>a!==b) ||
          baseline.run.totals.some((v,j)=>v!==run.totals[j]))) warnings.push("Unexplained result change with matching inputs. Check the engine and replay both runs.");
      if(run.meta.indexWarnings?.length) warnings.push("Provisional index treatment. Inspect the run in Diagnostics.");
      return {record,run,member:r.members[i-1],coverage,annualPass,...data,warnings};
    });
    const eligible=rows.filter(row=>row.comparable);
    for(const row of eligible) row.rank=1+eligible.filter(x=>x.run.summary.p80<row.run.summary.p80).length;
    return rows;
  }

  const el=(tag,text,cls,id)=>{
    const node=document.createElement(tag);
    if(text!==undefined) node.textContent=text;
    if(cls) node.className=cls;
    if(id) node.id=id;
    return node;
  };
  const div=(cls,id)=>el("div",undefined,cls,id);
  const small=message=>el("small",message);
  function details(label,id){
    const d=el("details",undefined,"coa-detail",id);
    d.append(el("summary",label));
    return d;
  }
  function button(id,label,action,primary=false){
    const b=el("button",label,primary?"btn primary":"btn",id);
    b.type="button";
    b.onclick=()=>perform(action);
    return b;
  }
  function field(parent,id,label,value,update,options=null,max=120){
    const box=el("label",label), node=el(options?"select":"input",undefined,"",id);
    if(options) for(const [k,text] of options) node.add(new Option(text,k));
    else node.maxLength=max;
    node.value=value??"";
    node.disabled=!update;
    if(!update) node.title=options ? node.selectedOptions[0]?.textContent||"" : node.value;
    if(update) node[options?"onchange":"oninput"]=()=>update(node.value,node);
    box.append(node); parent.append(box);
    return node;
  }
  function table(label,heads,rows,id){
    const scroll=div("coa-scroll",id);
    scroll.tabIndex=0;
    scroll.setAttribute("role","region"); scroll.setAttribute("aria-label",label);
    const grid=el("table");
    const header=grid.createTHead().insertRow();
    for(const text of heads){
      const th=el("th",text); th.scope="col"; header.append(th);
    }
    const body=grid.createTBody();
    for(const [title,...cells] of rows){
      const tr=body.insertRow(), th=el("th",title); th.scope="row"; tr.append(th);
      for(const content of cells){
        const td=tr.insertCell();
        if(content instanceof Node) td.append(content);
        else td.textContent=content??"—";
      }
    }
    scroll.append(grid);
    return scroll;
  }
  function diff(label,rows){
    const d=details(label+" · "+rows.length+" changed fields");
    const display=x=>typeof x==="object" && x!==null ? JSON.stringify(x) : String(x??"—");
    if(rows.length) d.append(table("Input differences",["Field","Baseline","Alternative"],
      rows.slice(0,100).map(row=>row.map(display))));
    if(rows.length>100) d.append(small("Showing the first 100. The set export contains both frozen models."));
    if(!rows.length) d.append(small("No captured inputs changed."));
    return d;
  }
  const resultCell=(v,explain)=>{
    const cell=div(v==null?"coa-unknown":v?"coa-met":"coa-miss");
    cell.append(el("strong",status(v)),small(explain));
    return cell;
  };
  function coverageCell({coverage:c,run},target){
    if(!c) return resultCell(null,"Incompatible");
    const n=run.totals.length;
    const cell=resultCell(c.met,c.count.toLocaleString("en-US")+" / "+n.toLocaleString("en-US")+" · "+percent(c.count/n));
    const bar=div("coa-meter"),value=el("span"),tick=el("i");
    bar.setAttribute("aria-hidden","true");
    bar.title="Coverage "+percent(c.count/n)+" · Target "+percent(target);
    value.style.width=100*c.count/n+"%";
    tick.style.left=100*target+"%";
    bar.append(value,tick);cell.append(bar);
    return cell;
  }
  function matrix(r,host){
    host.replaceChildren();
    if(!validTerms(r.terms)){
      host.append(el("p","Use $0–$10T in whole cents, a positive increment and a target above 0% through 100%.","coa-warn"));
      return;
    }
    const rows=describe(r), t=r.terms;
    const heads=["Decision criteria",...rows.map(({record},i)=>i?i+" · "+name(record):"Baseline · "+name(record))];
    const row=(text,f)=>[text,...rows.map(f)];
    const cells=[
      row("Run",({run})=>short(run.meta.runId)),
      row("Program ≥ "+percent(t.target),x=>coverageCell(x,t.target)),
      row("Minimum budget",({coverage:c})=>c?money(c.minimum):"—"),
      row("At minimum",({coverage:c})=>c?.at==null?"—":c.at.toLocaleString("en-US")+" qualify · "+c.required.toLocaleString("en-US")+" required"),
      row("One increment below",({coverage:c})=>c?.below==null?c?.minimum===0?"At zero":"—":money(c.previous)+" · "+c.below.toLocaleString("en-US")+" qualify"),
      row((t.year||"FY")+" mean cap",({annualPass,run,comparable})=>resultCell(annualPass,
        !comparable ? "Incompatible" : !t.year ? t.cap==null ? "No annual limit" : "Choose a fiscal year" :
          t.cap==null ? "Enter an annual cap" : money(run.fy.mean[run.fy.keys.indexOf(t.year)])+" / "+money(t.cap))),
      ...(t.unknown.trim()?[row(t.unknown,()=>resultCell(null,"External evidence needed"))]:[]),
      row("P80 rank · lower first",({rank})=>rank?"#"+rank:"Excluded"),
      ...["Point estimate","Mean","P50","P80","P90"].map((label,i)=>row(label,x=>x.comparable?money(x.metrics[i][2]):"—")),
      row("P80 change",x=>x.member?money(x.metrics[3][3]):"Reference")
    ];
    const basis=rows[0].run.meta;
    host.append(el("strong","Funding test · "+money(t.budget)+" · "+basis.outputBasis+" USD · base FY"+basis.baseYearFY),
      table("Course of action matrix",heads,cells,"coaMatrix"),
      small("A funding floor uses trial counts. Annual caps test the FY mean only. Ranks preserve ties and do not select an option. A dash indicates unavailable evidence."));
    const years=[...new Set(rows.flatMap(x=>x.run.fy.keys))].sort();
    const fy=details("Annual means and run settings","coaAnnual");
    fy.append(table("Annual means and settings",["Frozen evidence",...heads.slice(1)],[
      ...[1,5,4,6,7,8,9,10,11,13,14].map(i=>row(rows[0].facts[i][0],x=>x.facts[i][2])),
      ...years.map(y=>row(y,x=>x.comparable?money(x.run.fy.mean[x.run.fy.keys.indexOf(y)]):"—"))
    ]));
    host.append(fy);
    for(const [i,x] of rows.entries()){
      if(x.warnings.length) host.append(el("p",(i?"Option "+i:"Baseline")+" · "+x.warnings.join(" "),"coa-warn"));
      if(i) host.append(diff("Option "+i+" · "+title(x.record),x.changes));
    }
  }

  function termsEditor(r){
    const t=r.terms, controls=div("coa-fields coa-terms");
    const refresh=()=>{
      dirty=true;
      const reviewed=draft.members.some(m=>m.disposition!=="Open"), tested=!!draft.sweep;
      if(tested){draft.sweep=null;$("#coaSweepOutput")?.replaceChildren();}
      if(reviewed) draft.members.forEach((m,i)=>{
        m.disposition="Open";
        $("#coaDisposition"+i).value="Open";
      });
      if(reviewed || tested) report(["Decision limits changed.",reviewed?"Review the dispositions again.":"",tested?"Rerun the range to test these limits.":""].join(" "),true);
      matrix(r,$("#coaResults"));
    };
    const cash=(id,label,k)=>{
      field(controls,id,label,t[k],draft && ((v,node)=>{
        t[k]=k==="cap" && !v.trim()?null:parseMoneyInput(v);
        node.setAttribute("aria-invalid",String(t[k]!==null && (!validMoney(t[k]) || k==="increment" && !t[k])));
        refresh();
      }));
    };
    cash("coaBudget","Common budget · USD","budget");
    field(controls,"coaTarget","Coverage target (%)",Number((t.target*100).toFixed(8)),draft && ((v,node)=>{
      t.target=/^\d{1,3}(?:\.\d{1,6})?$/.test(v.trim()) ? Math.round(Number(v)*1e6)/1e8 : NaN;
      node.setAttribute("aria-invalid",String(!(t.target>0 && t.target<=1)));refresh();
    }));
    cash("coaStep","Increment · USD","increment");
    const years=[...new Set([t.year,...sources(r).flatMap(ref=>lookup(ref).run.fy.keys)])].filter(Boolean).sort();
    field(controls,"coaYear","Annual check",t.year,draft && (v=>{t.year=v;refresh();}),[["","No FY selected"],...years.map(y=>[y,y])]);
    cash("coaCap","Mean cap · USD","cap");
    field(controls,"coaUnknown","Untested criterion",t.unknown,draft && (v=>{t.unknown=v;refresh();})).placeholder="Optional";
    return controls;
  }
  function memberEditor(r){
    const block=div("coa-members");
    const choices=[...new Map([...records.values()].reverse().map(x=>[runId(x),x])).values()]
      .sort((a,b)=>String(b.run.meta.ranAt).localeCompare(String(a.run.meta.ranAt)));
    const active=sources(r).map(ref=>runId(lookup(ref)));
    const available=choices.filter(x=>!active.includes(runId(x)));
    const edit=(obj,k)=>draft && (v=>{obj[k]=v;dirty=true;});
    for(const [i,m] of r.members.entries()){
      const controls=div("coa-fields coa-member");
      const opts=[lookup(m.ref),...available].map(rec=>[rec.id,title(rec)]);
      field(controls,"coaRef"+i,"Option "+(i+1)+" · run",m.ref,draft && (v=>{
        if(draft.sweep?.source===m.ref) draft.sweep=null;
        m.ref=v;m.disposition="Open";m.reason="";dirty=true;draw("coaRef"+i);
      }),opts);
      field(controls,"coaIntent"+i,"Intent",m.intent,edit(m,"intent"));
      field(controls,"coaDisposition"+i,"Disposition",m.disposition,edit(m,"disposition"),statuses.map(x=>[x,x]));
      field(controls,"coaReason"+i,"Decision reason",m.reason,edit(m,"reason"),null,240);
      if(draft) controls.append(button("coaRemove"+i,"Remove",()=>{
        if(draft.sweep?.source===m.ref) draft.sweep=null;
        draft.members.splice(i,1);dirty=true;draw("coaCandidate");
      }));
      block.append(controls);
    }
    if(draft && r.members.length<8){
      const add=div("coa-fields coa-add");
      if(available.length){
        const selector=field(add,"coaCandidate","Add a completed run","",()=>{},[["","Choose a run…"],
          ...available.map(rec=>[rec.id,title(rec)+" · "+rec.run.meta.outputBasis+" · "+rec.run.meta.ranAt])]);
        add.append(button("coaAdd","Add option",()=>{
          const record=lookup(selector.value);
          requireThat(record,"Select a completed run to add.");
          draft.members.push({key:crypto.randomUUID(),ref:record.id,intent:name(record).slice(0,120),disposition:"Open",reason:""});
          dirty=true;draw("coaCandidate");
        }));
      }else add.append(small("Run another estimate or import additional records in Diagnostics to add options."));
      block.append(add);
    }
    return block;
  }

  // Range probes use the existing cancellable engine with a private snapshot.
  // Only completed probes become part of a draft. No probe calls applyResults.
  function sweepFields(inputs){
    const fields=[];
    for(const [i,v] of inputs.vars.entries()){
      if(v.type==="SCALAR" && ["COUNT","RATE","DOLLARS"].includes(v.unit)){
        fields.push({path:"vars/"+v.id+"/value",label:v.name,units:v.unit==="DOLLARS"?"USD":v.unit,value:v.value,
          edit:(model,n)=>{model.vars[i].value=n;}});
      }
    }
    for(const [i,line] of inputs.lines.entries()){
      if(line.baseMode==="NUMBER"){
        fields.push({path:"lines/"+line.id+"/baseCost",label:line.name+" · base cost",units:"USD",value:line.baseCost,
          edit:(model,n)=>{model.lines[i].baseCost=n;}});
      }
      if(!line.fyDriver && line.phasing && line.phasing.type!=="CUSTOM_FY"){
        fields.push({path:"lines/"+line.id+"/phasing",label:line.name+" · delay",units:"days",value:0,
          edit:(model,n)=>{
            const copy=model.lines[i];
            requireThat(Number.isInteger(n) && n<=3650,"Use whole-day delays of 0–3,650 days.");
            for(const k of ["start","end"]){
              const date=new Date((line.phasing[k]||line[k])+"T00:00:00Z");
              date.setUTCDate(date.getUTCDate()+n);
              requireThat(date.getUTCFullYear()<=2100,"Shift ends outside the supported years.");
              copy[k]=copy.phasing[k]=date.toISOString().slice(0,10);
            }
          }});
      }
    }
    return fields.filter(x=>x.path.length<=300 && Number.isFinite(x.value) && x.value>=0);
  }
  async function testRange(source,input){
    requireThat(!activeSimulation && source && input && validTerms(draft.terms),"Check the thresholds and finish the current simulation first.");
    const meta=source.run.meta, t=draft.terms;
    requireThat(modelSignature(state)===modelSignature(meta.inputs) && state.lastMeta?.runId===meta.runId &&
      meta.engineVersion===DIAG_BUILD,"Rerun the working estimate and add its current run before testing a range.");
    const start=readMoneyInput($("#coaLow")), end=readMoneyInput($("#coaHigh")), step=readMoneyInput($("#coaSpacing"));
    const size=(Math.round(end*100)-Math.round(start*100))/Math.round(step*100)+1;
    requireThat([start,end,step].every(validMoney) && step>0 && Number.isInteger(size) && size>=2 && size<=9,
      "Choose 2–9 evenly spaced values from low to high, with up to two decimal places.");
    const seeds=[meta.seed], seed=$("#coaRepeat").value.trim();
    if(seed){
      requireThat(/^\d{1,9}$/.test(seed) && Number(seed)!==meta.seed,"Use a different whole-number seed from 0 to 999,999,999.");
      seeds.push(Number(seed));
    }
    const result={source:source.id,path:input.path,input:input.label.slice(0,200),units:input.units,start,step,size,seeds,trials:meta.iterations,rows:[]};
    const job={id:newId(),stop:null};
    activeSimulation=job;
    sweepJob={abort:()=>{if(activeSimulation===job) cancelSimulation(false);}};
    try{
      for(const seed of seeds){
        for(let i=0;i<size;i++){
          const value=(Math.round(start*100)+i*Math.round(step*100))/100;
          const model=structuredClone(meta.inputs);
          model.settings.seed=seed;
          input.edit(model,value);
          const inflation=validateInflation(model), point=fiscalProfile("point",model);
          requireThat(!inflation.errors.length && !inflation.missing && !point.issues.length && point.checks.every(c=>c.ok),
            "Resolve missing indices or fiscal mismatches before testing this range.");
          report("Testing "+(result.rows.length+1)+" of "+size*seeds.length+" · "+input.label+" = "+value+". Use Cancel run to stop.");
          const outcome=await executeSimulation(job,model);
          requireThat(activeSimulation===job,"Range cancelled. No partial results saved.");
          const counts=caseVerify.coverage(outcome.totals,t.budget,t.target,t.increment);
          result.rows.push({seed,value,count:counts.count,required:counts.required,mean:outcome.summary.mean,p80:outcome.summary.p80,
            annual:outcome.fy.mean[outcome.fy.keys.indexOf(t.year)]??null});
        }
      }
      validateSweep(result,sources(draft));
      draft.sweep=result; dirty=true;
      rangeOutput(draft,$("#coaSweepOutput"));
      report("Range complete. Save the decision revision to retain these tests.");
    }finally{closeSimulation(job);sweepJob=null;}
  }
  function rangeOutput(r,host){
    host.replaceChildren();
    const s=r.sweep,t=r.terms;
    if(!s) return;
    const lines=[], crossings=[], meets=row=>row.count>=row.required;
    let sensitive=false;
    for(const [i,row] of s.rows.entries()){
      const changed=i%s.size && meets(row)!==meets(s.rows[i-1]);
      if(changed) crossings.push(row.seed+" · "+s.rows[i-1].value+" to "+row.value);
      if(i>=s.size && meets(row)!==meets(s.rows[i-s.size])) sensitive=true;
      const cap=t.cap!==null && row.annual!=null ? row.annual<=t.cap : null;
      lines.push([row.value,row.seed,money(row.mean),money(row.p80),row.count+" / "+s.trials,status(meets(row))+(changed?" · crossing":""),money(row.annual),status(cap)]);
    }
    host.append(el("strong",s.input+" · "+s.units+" · step "+s.step+" · "+title(lookup(s.source))),
      table("One-change range",["Value","Seed","Mean","P80","Covered","Program",t.year||"FY mean","Mean cap"],lines,"coaRange"),
      el("p",crossings.length?"Program crossings by seed · "+crossings.join(" / "):"No program crossing between the tested values."),
      small((sensitive?"The tested seeds disagree on program feasibility. ":s.seeds.length===1?"Seed sensitivity is untested. ":"The two seeds agree on program feasibility here. ")+
        "Only the listed points were tested. Annual and external limits remain separate. Stored probes are engine summaries, without independent trial verification."));
  }
  function rangePanel(r){
    const panel=details("Test one change across a range","coaProbe");
    const working=sources(r).map(lookup).find(item=>runId(item)===state.lastMeta?.runId &&
      modelSignature(item.run.meta.inputs)===modelSignature(state));
    const fields=working && pair(lookup(r.base),working).comparable ? sweepFields(working.run.meta.inputs) : [];
    if(draft && fields.length){
      panel.append(small("Rerun "+title(working)+" with one scalar, line cost or schedule delay varied. Test 2–9 points, with an optional second seed. The model and run history stay unchanged."));
      const form=div("coa-fields coa-probe");
      if(!probeInputs.has(working.id)) probeInputs.set(working.id,{coaParameter:"0"});
      const pending=probeInputs.get(working.id);
      const probe=(id,label,options)=>field(form,id,label,pending[id]||"",v=>pending[id]=v,options);
      const choose=probe("coaParameter","Input and current value",fields.map((f,i)=>[String(i),f.label+" · "+f.value+" "+f.units]));
      probe("coaLow","Low");
      probe("coaHigh","High");
      probe("coaSpacing","Step");
      probe("coaRepeat","Second seed").placeholder="Optional";
      form.append(button("coaTest","Run range",()=>testRange(working,fields[Number(choose.value)])));
      panel.append(form);
    }else if(draft) panel.append(small("Add the latest unchanged working run with matching dollars and method. Use a scalar quantity or rate, a numeric line cost or a date-phased line."));
    else if(!r.sweep) panel.append(small("No range was tested in this revision."));
    const output=div("coa-range","coaSweepOutput");
    rangeOutput(r,output);
    panel.append(output);
    return panel;
  }

  function draw(focusId){
    const opened=[...area.querySelectorAll("details[open][id]")].map(n=>n.id);
    const focus=area.contains(document.activeElement) && document.activeElement.id;
    const pin=pinned(), r=current||draft;
    const tools=div("coa-tools");
    area.replaceChildren(tools);
    if(history.length){
      const choices=[...history].reverse().map(x=>[x.id,"r"+x.revision+" · "+x.intent+" · "+short(x.id)+" · "+fmtTime(x.created)]);
      if(draft) choices.unshift(["","Unsaved draft · r"+draft.revision]);
      const select=field(tools,"coaHistory","Decision history",current?.id||"",v=>{
        const row=history.find(x=>x.id===v);
        if(row && discard()){report();openRevision(row);}
        else select.value=current?.id||"";
      },choices);
      select.disabled=choices.length<2;
    }
    const input=el("input",undefined,"","coaFile");
    input.type="file";input.hidden=true;input.accept=".json,application/json";
    input.onchange=()=>perform(async()=>{const file=input.files[0]; input.value=""; if(file && discard()) await importSet(file);});
    tools.append(input,button("coaImport","Open set",()=>input.click()));
    if(pin && (current || dirty || draft?.base!==pin.id)) tools.append(button("coaNew","New set from pin",()=>{
      if(discard()){ start(pin);draw("coaOwner");report(); }
    }));
    if(current){
      const download=button("coaExport","Export set",exportSet);
      download.setAttribute("aria-describedby","coaDisclosure");
      tools.append(download);
      area.append(small("Saved revision · "+fmtTime(current.created)+" · "+short(current.id)+(current.parent?" · derived from "+short(current.parent):"")));
      area.append(el("small","Export includes every prior revision on this branch, models, trial totals, notes and review text. Check the file before sharing.","","coaDisclosure"));
    }
    if(loadFailed || unsaved) area.append(el("p",loadFailed?"Decision history is unavailable or invalid. The original storage is untouched. Export new decisions before closing.":"Some decisions are only in memory. Export this set before closing.","coa-warn"));
    if(!r){
      area.append(el("p",pinnedComparison()?"This pin has no matching frozen evidence. Rerun and pin the result, or open a saved set.":"Pin a completed run below to start a comparison, or open a saved set from this browser or a file."));
      return;
    }
    const missing=sources(r).filter(x=>!records.has(x));
    if(missing.length){
      area.append(el("p","Missing frozen evidence · "+missing.map(short).join(", ")+". Restore the original review records or open the exported set.","coa-warn"));
      return;
    }
    if(sources(r).some(x=>caseReview.temporary(x))) area.append(el("p","Run evidence is only in memory. Export the saved set before closing or running again.","coa-warn"));
    const base=lookup(r.base), meta=base.run.meta;
    if(pin?.id!==r.base){
      area.append(el("p","Stale comparison · "+(pin?"The pinned run has changed.":"No matching baseline is pinned.")+
        " Showing the frozen decision against "+title(base)+". Review owner · "+(r.owner||"unassigned")+".","coa-warn"));
      if(pin){
        const before=meta.inputs, after=pin.run.meta.inputs;
        area.append(diff("Proposed baseline · "+title(pin),runInputDifferences(before,after)));
        tools.append(button("coaRebase","Rebase on pin",()=>current?revise(pin):rebase(pin)));
      }
    }
    if(current) tools.append(button("coaRevise","Revise as copy",()=>revise()));
    const metaBar=div("coa-meta");
    metaBar.append(el("strong","Baseline · "+title(base)),el("span",[meta.units,meta.outputBasis,"Base FY"+meta.baseYearFY,
      meta.iterations.toLocaleString("en-US")+" "+meta.sampling,"Seed "+meta.seed,layerText(meta)].join(" · ")));
    area.append(metaBar);
    const parent=r.parent && history.find(x=>x.id===r.parent);
    if(parent && parent.base!==r.base && lookup(parent.base)) area.append(diff("Prior to revised baseline",
      runInputDifferences(lookup(parent.base).run.meta.inputs,meta.inputs)));
    const recent=sources(r).map(lookup).find(x=>runId(x)===state.lastMeta?.runId);
    if(recent && modelSignature(recent.run.meta.inputs)!==modelSignature(state)){
      const affected=recent===base?"All "+r.members.length+" options":title(recent);
      area.append(el("p","Working inputs changed since "+title(recent)+". "+affected+" still use frozen assumptions. Rerun and review with "+(r.owner||"the assigned reviewer")+".","coa-warn"));
      area.append(diff("Working edits",runInputDifferences(recent.run.meta.inputs,snapshotEditableFromState(state))));
    }
    const editor=div("coa-fields coa-editor");
    const edit=k=>draft && (v=>{draft[k]=v;dirty=true;});
    field(editor,"coaOwner","Review owner",r.owner,edit("owner"),null,80).placeholder="Role or initials";
    field(editor,"coaObjective","Decision objective",r.intent,edit("intent"));
    field(editor,"coaReason","Revision rationale",r.reason,edit("reason"),null,500);
    area.append(editor,memberEditor(r));
    const decision=div("coa-subhead");
    decision.append(el("strong","Funding tests"));
    if(draft) decision.append(small("This set uses independent thresholds. Starting budget from "+
      ({analyst:"the recorded decision",floor:"the baseline coverage floor",limit:"the upper supported limit"}[base.decision.budgetSource])+"."));
    area.append(decision,termsEditor(r));
    const results=div("coa-results","coaResults");
    area.append(results);
    matrix(r,results);
    area.append(rangePanel(r));
    if(draft){
      const saveButton=button("coaSave","Save revision "+draft.revision,save,true);
      saveButton.disabled=pin?.id!==r.base;
      const actions=div("coa-actions");
      actions.append(saveButton,small("Save locally before closing. Each revision preserves its parent. No notifications are sent."));
      area.append(actions);
    }
    for(const id of opened){ const d=document.getElementById(id);if(d) d.open=true; }
    if(focusId||focus) document.getElementById(focusId||focus)?.focus({preventScroll:true});
  }
  async function perform(fn){
    if(busy) return;
    const focus=document.activeElement;
    try{
      busy=true; report();
      const result=fn();
      if(result?.then){
        area.inert=true;
        await result;
      }
    }catch(error){
      report(error.name==="AbortError"?"Range cancelled. No partial results saved.":error.message,true);
      if(section.open && section.getClientRects().length) note.scrollIntoView({block:"center",behavior:"instant"});
    }finally{
      area.inert=false;busy=false;
      if(focus?.isConnected && document.activeElement===document.body) focus.focus({preventScroll:true});
      if(refreshPending){refreshPending=false;refresh();}
    }
  }
  async function refresh(){
    if(!section?.open || diagnosticChild || storageAccess.resetting) return;
    if(busy){refreshPending=true;return;}
    const token=++generation;
    try{
      const items=await caseReview.list();
      if(token!==generation) return;
      records=new Map(items.map(item=>[item.id,item]));
      if(!loaded){
        let rows=[];
        try{
          lastRaw=localStorage.getItem(key);
          if(lastRaw){rows=JSON.parse(lastRaw);checkImportData(rows);await checkHistory(rows);}
        }catch{loadFailed=true;rows=[];}
        if(token!==generation) return;
        history=rows;loaded=true;
        current=history.at(-1)||null;
      }
      const pin=pinned();
      if(!current && !dirty && pin && draft?.base!==pin.id) start(pin);
      draw();
    }catch(error){report(error.message,true);}
  }
  function render(host){
    if(!host || diagnosticChild) return;
    if(!section){
      section=details("Compare courses of action","coaPanel");
      section.className="card";
      section.querySelector("summary").append(el("span","Multiple runs · funding limits · decision history"));
      note=el("p","","","coaStatus");note.setAttribute("role","status");
      area=div("coa-body"); section.append(note,area);
      section.ontoggle=refresh;
      document.addEventListener("case:review",refresh);
      document.addEventListener("case:pin",refresh);
    }
    if(section.parentElement!==host)host.append(section);
    refresh();
  }
  function references(id){
    if(loaded) return history.some(row=>sources(row).includes(id));
    try{return !!localStorage.getItem(key)?.includes(id)}catch{return false}
  }
  // Read-only adapter for reviewer questions. No user-provided text, notes,
  // other source IDs or per-trial samples may pass this boundary.
  async function boundHistory(recordId){
    try{
      if(!hash(recordId) || diagnosticChild || storageAccess.resetting) return [];
      const record=await caseReview.get(recordId);
      if(!record) return [];
      const rows=loaded ? history : JSON.parse(localStorage.getItem(key)||"[]");
      checkImportData(rows);
      await checkHistory(rows);
      return rows.filter(r=>r.sweep?.source===recordId && boundSweep(r,record));
    }catch{return [];}
  }
  async function pivots(recordId){return (await boundHistory(recordId)).map(r=>r.id);}
  async function pivot(revisionId,recordId){
    if(!hash(revisionId)) return null;
    const r=(await boundHistory(recordId)).find(r=>r.id===revisionId);
    if(!r) return null;
    const {budget,target,increment,year,cap}=r.terms;
    const {units,start,step,size,seeds,trials,rows}=r.sweep;
    return freezeRunInputs({revisionId,recordId,units,start,step,size,seeds:[...seeds],trials,
      terms:{budget,target,increment,year,cap},rows:rows.map(({seed,value,count,required,mean,p80,annual})=>
        ({seed,value,count,required,mean,p80,annual}))});
  }
  return Object.freeze({render,clear,references,pivot,pivots});
})();
function renderAlternatives(host){caseAlternatives.render(host);}
function clearAlternatives(){caseAlternatives.clear();}
