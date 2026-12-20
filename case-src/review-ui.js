// The review is read-only. Working lines are opened only on an explicit drillback.
function reviewLauncher(receipt,result){
  const bar=document.createElement("div");
  bar.className="review-launcher";
  const action=document.createElement("button");
  action.className="btn sm";action.type="button";action.id="reviewRun";
  action.textContent=result?"Review this run":"Review library";
  action.onclick=()=>openRunReview(action,result?.meta?.runId);
  const note=document.createElement("small");
  note.dataset.reviewNotice="";note.setAttribute("aria-live","polite");
  note.textContent=caseReview.status();
  bar.append(action,note);
  receipt.querySelector("h2").after(bar);
}

function openRunReview(opener,runId,fromCharts=false){
  const panel=document.createElement("dialog");
  panel.id="caseReview";panel.setAttribute("aria-labelledby","reviewHeading");
  document.body.append(panel);
  function el(parent,tag,value,cls){
    const e=document.createElement(tag);
    if(value!=null)e.textContent=value;
    if(cls)e.className=cls;
    parent.append(e);return e;
  }
  const number=v=>typeof v==="number"?v.toLocaleString("en-US",{maximumSignificantDigits:15}):v==null?"—":String(v);
  const dollars=v=>Number.isFinite(v)?decisionMoney(v):"—";
  const pct=v=>Math.round(v*100)+"%";
  function button(parent,name,click,id){
    const b=el(parent,"button",name);
    if(id)b.id=id;
    b.type="button";
    b.onclick=async()=>{try{await click(b)}catch(error){tell(error.message||"Action failed.",true)}};
    return b;
  }
  function field(parent,tag,name,id){
    const l=el(parent,"label");el(l,"span",name);
    const control=el(l,tag);control.id=id;
    return control;
  }
  function options(select,rows,value){
    select.replaceChildren(...rows.map(([id,label])=>new Option(label,id)));
    if(value!=null)select.value=value;
  }
  function facts(parent,pairs){
    const dl=el(parent,"dl");
    for(const [k,v] of pairs){el(dl,"dt",k);el(dl,"dd",v??"Unavailable")}
  }
  function raw(parent,title,data){
    const d=el(parent,"details");el(d,"summary",title);el(d,"pre",JSON.stringify(data,null,2)).tabIndex=0;return d;
  }
  const name=r=>String(r.run.meta.inputs.workspaceIdentity?.name||r.run.meta.inputs.provenance?.packageName||"Working estimate")
    .replace(/^Example \(Full Program LCC\): RAVENSHIELD Avionics Upgrade \(fictional\)/,"RAVENSHIELD");
  const header=el(panel,"header",null,"rv-bar");
  el(header,"h2","Run review").id="reviewHeading";
  const selector=el(header,"select");selector.id="reviewSelect";selector.setAttribute("aria-label","Frozen run and decision");
  button(header,"Close",()=>panel.close(),"reviewClose").autofocus=true;
  const body=el(panel,"div",null,"rv-content");
  const message=el(body,"p","Opening saved reviews…","rv-message");
  message.setAttribute("role","status");
  function tell(t,error=false){
    message.textContent=t;
    message.classList.toggle("rv-alert",error);
    if(t)body.scrollTop=0;
  }
  const context=el(body,"div"),nav=el(body,"div",null,"rv-bar rv-nav"),view=el(body,"div",null,"rv-view");
  const footer=el(panel,"footer",null,"rv-bar");
  const file=el(footer,"input");file.type="file";file.accept=".json,application/json";file.hidden=true;
  const importButton=button(footer,"Open JSON",()=>file.click(),"reviewImport");
  const save=button(footer,"Export review",()=>{
    downloadTextFile(JSON.stringify(record),"CASE-review-"+record.id.slice(0,12)+".json","application/json");
  },"reviewExport");
  save.disabled=true;
  el(footer,"small","Full review files include inputs, notes and trial totals. Check before sharing.");
  let library=[], record,rows=[],stopReads, focusPath, returning=true;
  const dismiss=()=>{stopReads?.();panel.remove();if(returning)(opener.isConnected?opener:$("#reviewRun"))?.focus({preventScroll:true})};
  panel.addEventListener("close",dismiss,{once:true});
  panel.addEventListener("keydown",e=>e.stopPropagation());
  panel.showModal();
  file.onchange=async()=>{
    const f=file.files[0];file.value="";if(!f)return;
    importButton.disabled=true;
    try{
      if(f.size>caseReview.LIMIT)throw Error("Choose a run review no larger than 12 MiB.");
      const data=JSON.parse(await f.text());
      const imported=await caseReview.import(data);
      await load(imported.id);
      tell("Review opened. The working estimate has not changed.");
    }catch(err){tell(err instanceof SyntaxError?"Invalid JSON. Choose the original review export.":err.message,true)}
    finally{importButton.disabled=false}
  };
  selector.onchange=()=>show(selector.value);
  async function load(id){
    library=await caseReview.list();
    const current=fromCharts && !id ? library.find(r=>r.run.meta.runId===runId && r.decision.increment===.01 &&
      r.decision.budget===readMoneyInput($("#inBudget")) && pct(r.decision.target)===$("#decisionPercentile").value+"%"):null;
    const selected=current||library.find(r=>id?r.id===id:r.run.meta.runId===runId);
    const absent=runId && !id && !selected;
    const label=r=>name(r)+" · "+dollars(r.decision.budget)+" / "+pct(r.decision.target)+" · "+r.id.slice(0,7)+" · "+r.run.meta.ranAt+" · "+r.run.meta.runId.slice(0,8);
    options(selector,[...(!library.length||absent?[["","Choose a saved review"]]:[]),...library.map(r=>[r.id,label(r)])],
      absent?"":selected?.id||library[0]?.id);
    selector.disabled=!library.length;
    show(selector.value);
    if(fromCharts && !id && selected && !current){
      switchMode("decision");
      $("#reviewUseBudget")?.click();
      tell("Charts has different funding settings. Save a new decision to use them in a briefing. The saved review is unchanged.");
    }
    fromCharts=false;
    if(absent)tell("This run has no complete review record. Older results may lack line or trial evidence. Run again or open a saved review. "+caseReview.status(),true);
  }
  function show(id){
    stopReads?.();stopReads=null;
    record=library.find(r=>r.id===id);save.disabled=!record;
    tell(caseReview.status(),!!caseReview.status());view.replaceChildren();nav.replaceChildren();context.replaceChildren();
    if(!record){
      el(view,"h3","No review selected");
      el(view,"p","Complete a run or open a CASE run review JSON file. A scenario package restores an editable model. A summary alone cannot recover the trials or omitted assumptions.");
      return;
    }
    const {run:r,decision:d}=record,m=r.meta;
    rows=caseVerify.check(r,d);
    const caption=el(context,"div",null,"rv-caption");
    el(caption,"strong",m.outputBasis+" USD · Base FY"+m.baseYearFY);
    el(caption,"span",number(m.iterations)+" "+m.sampling+" trials · Seed "+m.seed);
    el(caption,"span","Run "+m.runId.slice(0,8)+" · Decision "+id.slice(0,8));
    const old=modelSignature(m.inputs)!==modelSignature(state);
    el(caption,"strong",old?"Working inputs differ":"Inputs match worksheet",old?"rv-warning":"rv-pass");
    const strip=el(context,"div",null,"rv-stats");
    for(const [title,amount] of [["Point estimate",r.summary.pe],["Mean",r.summary.mean],["P80",r.summary.p80],
      ["Minimum for ≥"+pct(d.target),d.coverage.minimum]]){
      const item=el(strip,"div");el(item,"small",title);el(item,"strong",dollars(amount));
    }
    for(const [key,label] of [["checks","Checks & sources"],["decision","Funding decision"],["evidence","Run evidence"]]){
      const b=button(nav,label,()=>switchMode(key),"review-"+key);b.dataset.page=key;
    }
    if(typeof reviewQuestions!=="undefined"){
      button(nav,"Ask about this run",()=>switchMode("questions"),"review-questions").dataset.page="questions";
    }
    if(typeof openCaseBriefing==="function")button(nav,"Create briefing",b=>{
      if(modeChanged() && !confirm("Use the saved decision of "+dollars(d.budget)+" at "+pct(d.target)+"? Save a new decision first to include the pending edits."))return;
      openCaseBriefing(record,b);
    },"reviewBriefing");
    switchMode("checks");
  }
  function modeChanged(){return view.querySelector(".rv-form[data-modified=true]")!=null}
  function switchMode(key,path){
    stopReads?.();stopReads=null;focusPath=path;view.replaceChildren();
    for(const b of nav.querySelectorAll("[data-page]"))b.setAttribute("aria-pressed",String(b.dataset.page===key));
    if(key==="checks")inventory();
    if(key==="decision")funding();
    if(key==="evidence")evidence();
    if(key==="questions")stopReads=reviewQuestions(view,record,(path,id)=>{
      if(id!==record.id){
        if(!library.some(o=>o.id===id) || !confirm("Switch to the cited review "+id.slice(0,8)+"? This ends the current question session."))return;
        selector.value=id;show(id);
      }
      switchMode("checks",path);
      view.querySelector('[aria-pressed="true"]')?.focus();
    });
  }
  function inventory(){
    const fail=rows.filter(r=>r.status==="fail").length, passes=rows.filter(r=>r.status==="pass").length;
    const applicable=rows.filter(r=>r.status!=="not applicable").length;
    const count=el(view,"div",null,"rv-count");
    const incomplete=rows.some(r=>r.path==="inventory");
    el(count,"strong",incomplete?"Incomplete inventory · inspect exceptions":applicable?number(passes)+" of "+number(applicable)+" applicable checks passed":"No applicable checks");
    if(fail)el(count,"strong",fail+" failed","rv-error");
    el(count,"span","Includes missing and unsupported items. Sampling methods and assumptions require expert review.");
    const layout=el(view,"div",null,"rv-layout");
    const ledger=el(layout,"section"),detail=el(layout,"section",null,"rv-detail");
    detail.id="reviewDetail";detail.tabIndex=-1;detail.setAttribute("aria-label","Calculation details");
    const tools=el(ledger,"div",null,"rv-filters");
    const filter=field(tools,"select","Show","reviewFilter");
    const search=field(tools,"input","Find a check","reviewSearch");
    search.type="search";search.placeholder="WBS, formula, FY, path…";
    const groups=["all","exceptions","fail","missing evidence","unsupported","pass","not applicable"];
    const test=(r,type)=>type==="all" || (type==="exceptions"?!["pass","not applicable"].includes(r.status):r.status===type);
    const labels=["All checks","Exceptions","Failed","Missing evidence","Unsupported","Passed","Not applicable"];
    options(filter,groups.map((g,i)=>[g,labels[i]+" ("+rows.filter(r=>test(r,g)).length+")"]),"all");
    const list=el(ledger,"div",null,"rv-items");list.id="reviewRows";
    const more=el(ledger,"div",null,"rv-more");
    const lineMap=new Map(record.run.meta.inputs.lines.map(l=>[l.id,l]));
    function title(r){
      const l=lineMap.get(r.lineId);
      const names={totals:"Program trials",length:"Count",summary:"Program",pointBY:"Base cost",point:"Point",mean:"Mean",
        pe:"Point estimate",factor:"Index ratio",weight:"Weight",wbs:"WBS",fy:"Fiscal",min:"Minimum",max:"Maximum",
        stdev:"Std. deviation",source:"Source",decision:"Decision",p10:"P10",p50:"P50",p80:"P80",p90:"P90"};
      const term=(l?r.path.split(".").slice(2):r.path.split(".")).map(k=>Object.hasOwn(names,k)?names[k]:decodeURIComponent(k)).join(" · ");
      return (l?(l.wbs||"Unassigned")+" "+l.name+" / ":"")+term;
    }
    let shown=50;
    function render(){
      const term=search.value.trim().toLowerCase();
      const matches=rows.filter(r=>test(r,filter.value)&&(!term||[title(r),r.note,r.path,lineMap.get(r.lineId)?.baseExpr].join(" ").toLowerCase().includes(term)));
      const current=matches.find(r=>r.path===focusPath)||matches[0];
      list.replaceChildren();more.replaceChildren();detail.replaceChildren();
      if(!current){el(list,"p","No matching calculations.");return}
      shown=Math.max(shown,matches.indexOf(current)+1);
      function select(r,b,move){
        focusPath=r.path;
        const prior=list.querySelector('[aria-pressed="true"]');
        if(prior){prior.setAttribute("aria-pressed","false");prior.tabIndex=-1}
        b.setAttribute("aria-pressed","true");b.tabIndex=0;
        source(detail,r,lineMap,check=>{
          filter.value="all";search.value="";focusPath=check.path;render();
        });
        if(move && matchMedia("(max-width:760px)").matches)detail.focus();
      }
      const choices=matches.slice(0,shown);
      for(const r of choices){
        const b=button(list,null,b=>select(r,b,true));
        b.tabIndex=-1;b.setAttribute("aria-pressed","false");
        el(b,"span",title(r));el(b,"small",r.status,"rv-"+r.status.split(" ")[0]);
        b.onkeydown=e=>{
          if(!["ArrowDown","ArrowUp","Home","End"].includes(e.key))return;
          e.preventDefault();
          const next=e.key==="ArrowDown"?b.nextElementSibling:e.key==="ArrowUp"?b.previousElementSibling:
            e.key==="Home"?list.firstElementChild:list.lastElementChild;
          if(next){next.focus();select(choices[Array.from(list.children).indexOf(next)],next,false)}
        };
        if(r===current)select(r,b,false);
      }
      if(choices.length<matches.length)button(more,"Show more",()=>{shown+=50;render()});
      el(more,"small",number(choices.length)+" / "+number(matches.length)+" · ↑ ↓ to inspect");
      if(focusPath)list.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:"nearest"});
    }
    filter.onchange=search.oninput=()=>{shown=50;focusPath=null;render()};
    render();
  }
  function source(detail,r,lines,link){
    detail.replaceChildren();
    const run=record.run,inputs=run.meta.inputs,line=lines.get(r.lineId);
    const heading=el(detail,"div",null,"rv-bar");
    const readable=r.path.split(".").map(k=>{try{return decodeURIComponent(k)}catch{return k}}).join(" · ");
    el(heading,"h3",line?line.name:readable);
    el(heading,"strong",r.status,"rv-"+r.status.split(" ")[0]);
    el(detail,"p",r.note||"The observed value was compared with the independent calculation.");
    const values=el(detail,"div",null,"rv-values");
    for(const [title,v] of [["Recomputed",r.expected],["Recorded",r.observed]]){
      const pair=el(values,"div");el(pair,"small",title+" · "+(r.units||"value"));el(pair,"strong",number(v)).title=String(v);
    }
    if(line){
      const l=run.lines.find(l=>l.id===line.id);
      el(detail,"h4","Frozen input · "+(line.wbs||"Unassigned")+" · "+line.appn);
      el(detail,"code",line.baseMode==="FORMULA"?line.baseExpr:dollars(line.baseCost)+" BY");
      const orig=rows.find(row=>row.lineId===line.id && row.path.endsWith(".pointBY"));
      const refs=orig?.sources||[];
      const vars=inputs.vars.filter(v=>refs.includes("meta.inputs.vars."+caseVerify.key(v.id)));
      if(vars.length)facts(detail,vars.map(v=>[v.name,v.type==="SCALAR"?number(v.value)+" "+v.unit:JSON.stringify(v.series)]));
      for(const other of lines.values()){
        if(other===line || !refs.includes("lines."+caseVerify.key(other.id)+".pointBY"))continue;
        const check=rows.find(row=>row.lineId===other.id&&row.path.endsWith(".pointBY"));
        if(check)button(detail,"Trace "+other.name,()=>link(check));
      }
      el(detail,"p",(line.fyDriver?"Fiscal quantities · "+line.fyDriver:
        (line.start||"Undated")+" — "+(line.end||"")+" · "+String(line.phase||"Annual").replaceAll("_"," ").toLowerCase())+" · "+dollars(l.pointBY)+" BY");
      const wrap=el(detail,"div",null,"rv-table");
      wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label","Frozen point by year");
      const t=el(wrap,"table"),header=t.createTHead().insertRow();
      for(const h of ["FY","Weight","Factor","Point · "+run.meta.outputBasis])el(header,"th",h).scope="col";
      const tb=t.createTBody();
      const annual=new Map(rows.filter(c=>c.lineId===line.id && c.path.endsWith(".point")).map(c=>[c.fy,c]));
      run.fy.keys.forEach((fy,i)=>{
        const tr=tb.insertRow();if(fy===r.fy)tr.className="rv-mark";
        el(tr,"th",fy).scope="row";
        const check=annual.get(fy);
        if(check?.status==="not applicable"){
          const empty=tr.insertCell();empty.colSpan=3;empty.textContent="Outside schedule";return;
        }
        if(check?.status!=="pass")tr.className="rv-provisional";
        const weight=l.pointWeights[i],factor=l.pointFactors[i],point=l.pointBY*weight*factor;
        for(const [label,value] of [[(100*weight).toFixed(3)+"%",weight],[number(factor),factor],[dollars(point),point]]){
          const cell=tr.insertCell();cell.textContent=label;cell.title=String(value);
        }
        if(check?.status!=="pass")tr.lastElementChild.append(" · "+(check?.status||"unchecked"));
      });
      const working=state.lines.find(l=>l.id===line.id);
      if(working)button(detail,"Open working line",()=>{returning=false;panel.close();openCheckTarget({line:working})},"reviewDrill");
      raw(detail,"Original line and referenced inputs",{line,variables:vars,indices:inputs.inflationTables[line.appn]});
    }
    raw(detail,"Evidence path, precision and tolerance",r);
    button(detail,"Back to checks",()=>view.querySelector('[aria-pressed="true"]')?.focus(),"reviewBack");
  }
  function funding(){
    const {decision:d,run:r}=record,m=r.meta;
    const grid=el(view,"div",null,"rv-layout");
    const form=el(grid,"section",null,"rv-form");
    el(form,"h3","Test a funding decision");
    const budget=field(form,"input","Budget · "+m.outputBasis+" USD","reviewBudget");
    budget.value=String(d.budget);
    const target=field(form,"input","Minimum coverage (%)","reviewTarget");
    target.type="number";target.min="1";target.max="100";target.step="1";target.value=Math.round(d.target*100);
    const increment=field(form,"input","Permitted increment · USD","reviewIncrement");increment.value=String(d.increment);
    const other=field(form,"select","Comparison run for context","reviewAgainst");
    const byId=new Map(library.filter(o=>o.run.meta.runId!==m.runId).map(o=>[o.run.meta.runId,o]));
    options(other,[["","None"],...Array.from(byId,([id,o])=>[id,name(o)+" · "+id.slice(0,8)]),
      ...d.comparedRunIds.filter(id=>!byId.has(id)).map(id=>[id,"Unavailable · "+id.slice(0,8)])],d.comparedRunIds[0]||"");
    const scope=field(form,"textarea","Review exclusions · one per line","reviewScope");
    scope.value=d.exclusions.join("\n");scope.placeholder="Optional. All costs and trials still count.";
    const block=el(grid,"section",null,"rv-detail");
    block.setAttribute("aria-live","polite");
    const params=()=>({budget:parseMoneyInput(budget.value),increment:parseMoneyInput(increment.value),target:target.valueAsNumber/100,
      comparedRunIds:other.value?[other.value]:[],exclusions:scope.value.split("\n").map(v=>v.trim()).filter(Boolean)});
    const actions=el(form,"div",null,"rv-bar");
    const apply=button(actions,"Save new decision",async b=>{
      b.disabled=true;
      try{
        const next=await caseReview.revise(record.id,params());
        await load(next.id);switchMode("decision");tell("New decision saved with the same trial evidence. "+caseReview.status());
      }finally{b.disabled=false}
    },"reviewSave");
    if(m.runId===state.lastMeta?.runId)button(actions,"Use Charts settings",()=>{
      budget.value=$("#inBudget").value;target.value=$("#decisionPercentile").value;increment.value=".01";preview();
    },"reviewUseBudget");
    function preview(){
      block.replaceChildren();apply.disabled=true;form.dataset.modified="true";
      try{
        const p=params();
        if(!Number.isInteger(target.valueAsNumber))throw Error("Choose a whole percentage from 1 through 100.");
        const c=caseVerify.coverage(r.totals,p.budget,p.target,p.increment);
        const changed=Object.entries(p).some(([k,v])=>JSON.stringify(d[k])!==JSON.stringify(v));
        apply.disabled=!changed;
        form.dataset.modified=String(changed);
        el(block,"small",changed?"Unsaved decision · original retained":"Saved decision · "+({floor:"initial funding floor",analyst:"entered budget",limit:"budget capped at $10 trillion"})[d.budgetSource]);
        el(block,"h3",c.met?"Target met":"Below target",c.met?"rv-pass":"rv-warning");
        el(block,"p",number(c.count)+" of "+number(m.iterations)+" trials at or below "+dollars(p.budget)+" · "+(100*c.count/m.iterations).toFixed(4)+"%");
        facts(block,[["Trials required",number(c.required)],["Minimum for ≥"+pct(p.target),dollars(c.minimum)],
          ["At minimum",number(c.at)],["Previous increment",dollars(c.previous)],["At previous increment",number(c.below)],
          ["Reported P"+Math.round(p.target*100),dollars(r.totals[Math.round(p.target*(m.iterations-1))])]]);
        el(block,"p","CASE sorts total trial costs, takes observation "+number(c.required)+" and rounds up to the permitted increment. The reported percentile uses the nearest index. The two amounts can differ.");
        if(c.minimum==null)el(block,"p","No qualifying budget within the $10 trillion limit.","rv-warning");
        else button(block,"Use minimum budget",()=>{budget.value=String(c.minimum);preview()},"reviewFloor");
        el(block,"p","Saving a new decision leaves the model and earlier reviews intact. Review exclusions document scope only.");
      }catch(err){el(block,"p",err.message,"rv-error")}
    }
    form.oninput=preview;preview();
  }
  function evidence(){
    const {run:r,decision:d}=record,m=r.meta;
    const grid=el(view,"div",null,"rv-layout"),left=el(grid,"section"),right=el(grid,"section");
    el(left,"h3","Frozen evidence");
    facts(left,[["Run ID",m.runId],["Completed",m.ranAt],["Engine",m.engineVersion],["Method",m.methodVersion],
      ["Model",m.modelFingerprint],["Quantiles",m.quantileConvention],["Run warnings",r.warnings.length],
      ["Subgroups",r.wbs.approx?"Sampled · "+number(r.wbs.quantiles?.size)+" trials":"Full trial set"],
      ["Checker","CASE arithmetic v"+caseVerify.version],["Review",caseReview.temporary(record.id)?"In memory only":"Browser library"]]);
    raw(left,"Input warnings",r.warnings).open=!!r.warnings.length;
    raw(left,"Decision and scope",d);
    raw(left,"Layers and settings",m.inputs.settings);
    el(right,"h3","SHA-256 integrity");
    el(right,"p","These digests identify the evidence and detect changes. Anyone can recompute a digest. It does not identify a reviewer or certify assumptions.");
    facts(right,[["Model",record.modelHash],["Trials",record.trialsHash],["Run",record.runHash],["Decision",record.decisionHash],["Record",record.id]]);
    button(right,"Remove from library",async()=>{
      const linked=typeof caseAlternatives!=="undefined" && caseAlternatives.references?.(record.id);
      if(!confirm((linked?"An alternative uses this review. Its evidence will become unavailable. ":"")+"Remove this review from this browser? Export a copy first. The working model and downloaded copies are unaffected."))return;
      await caseReview.remove(record.id);runId=null;await load();
    },"reviewRemove");
  }
  load().catch(e=>tell(e.message,true));
}
