// Keep the same live controls (and their original input bindings) across panels.
const desk = {active:"inputs",branch:"",folded:new Set(),frame:0,ready:false,columns:"cost",line:""};
const deskTabs = [
  ["inputs","WBS & Inputs","M3 4h18v16H3z M3 9h18 M9 9v11 M15 9v11 M3 14h18"],
  ["fiscal","FY Profile","M3 20h18 M5 16v-5h3v5z M11 16V4h3v12z M17 16V8h3v8z"],
  ["charts","Charts","M3 4v16h18 M6 16C15 16 10 6 21 6"],
  ["compare","Compare Runs","M3 7h17l-4-4 M21 17H4l4 4"],
  ["checks","Diagnostics","M3 5h18v14H3z M3 12h5l2-4 3 8 2-4h6"]
];
function deskIcon(path){
  return `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
}
function mountDesk(){
  if(diagnosticChild) return;
  const app=$(".app");
  document.body.classList.add("estimating");
  const wrapper=document.createElement("div");
  wrapper.id="desk";
  wrapper.innerHTML=`
    <a class="desk-skip" href="#deskMain">Skip to the active worksheet</a>
    <header class="desk-head">
      <div class="desk-brand" title="Cost Analysis & Simulation Engine"><svg width="28" height="30" aria-hidden="true" viewBox="0 0 28 30"><path fill="#54d8bd" d="M1 6 15 0l12 5-14 6zM1 15l6-3 6 3 8-3.5 6 2.5-14 6zM1 24l6-3 6 3 8-3.5 6 2.5-14 6z"/></svg><h1>CASE</h1></div>
      <button type="button" id="deskScenario" data-drawer="scenarioCard" title="Open or save a scenario">${deskIcon("M6 9l6 6 6-6")}</button>
      <button id="deskBasis" data-drawer="settingsDesk"></button>
      <div id="deskStatus"></div>
      <div id="deskActions"></div>
    </header>
    <div class="desk-nav"><nav role="tablist" aria-label="Estimate workspace">${deskTabs.map(([id,name,icon])=>`<button role="tab" id="tab-${id}" aria-controls="panel-${id}" data-tab="${id}">${deskIcon(icon)}${name}</button>`).join("")}</nav><div id="deskHelp"></div></div>
    <aside id="caseNotice" aria-label="Training and data use">
      <span><strong>Training only</strong> <span>Use fictional data. This browser can retain your work.</span></span>
      <button type="button" id="casePrivacy" aria-haspopup="dialog" aria-controls="casePrivacyPanel">Privacy &amp; sharing</button>
    </aside>
    <div id="deskProgress"></div>
    <main id="deskMain" tabindex="-1">${deskTabs.map(([id])=>`<section role="tabpanel" id="panel-${id}" aria-labelledby="tab-${id}" tabindex="0" hidden><div id="desk-${id}" class="desk-pane"></div></section>`).join("")}</main>
    <div id="deskMessages"></div>
    <footer><span>CASE &nbsp; / &nbsp; Cost Analysis &amp; Simulation Engine</span><button id="deskExamples" type="button" data-drawer="scenarioCard">Fictional program example</button><span id="deskVersion"></span></footer>`;
  app.prepend(wrapper);
  setupPrivacyPanel(wrapper);
  const move=(to,...ids)=>ids.forEach(id=>$(to).append(document.getElementById(id)));
  $("#deskScenario").prepend($("#workspaceName"));
  move("#deskBasis","workspaceBasis");
  move("#deskStatus","runStamp");
  move("#deskActions","btnImport","btnExport","btnRun");
  $("#btnRun").innerHTML=deskIcon("M6 3l14 9-14 9z")+"Run estimate";
  move("#deskHelp","workspaceHealth","tourMenu","btnHelp");
  move("#deskProgress","runProgress","btnCancelRun");
  move("#deskMessages","storageRecovery","statusBox");
  $("#statusBox").classList.add("idle");
  $("#statusBox").setAttribute("role","status");
  $("#deskVersion").textContent=DIAG_BUILD+"  ·  USD  ·  Federal FY";
  $("#desk-inputs").innerHTML=`
    <div class="desk-tools">
      <div id="deskEdit"></div>
      <div class="desk-tools-secondary">
        <button data-drawer="varsCard">Variables</button>
        <button data-drawer="inflationCard">Indices</button>
        <button data-drawer="riskRegisterCard">Risk register</button>
        <button data-drawer="settingsDesk">${deskIcon("M3 6h4m4 0h10M7 4h4v4H7zM3 17h10m4 0h4m-8-2h4v4h-4z")} Run settings</button>
      </div>
    </div>
    <div id="drawers"><details class="card" id="settingsDesk"><summary>Run settings</summary><div class="cardBody" id="deskConfig"></div></details></div>
    <div id="workbench">
      <aside id="structure" aria-label="Work breakdown structure">
        <div class="sheet-title"><h2>Work breakdown</h2><button data-drawer="wbsLibraryCard">Library</button></div>
        <div class="search-line">${deskIcon("M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M16 16l6 6")}<input id="deskSearch" type="search" placeholder="Find WBS or line" aria-label="Find WBS or line"></div>
        <div id="branchNav"><button id="deskAll"></button><button id="deskMissing"></button></div>
        <div class="branch-head"><span>WBS element</span><span>Direct</span><span>Roll-up</span></div>
        <div id="branchRows" role="tree" aria-label="Point estimate by WBS"></div>
        <div class="tree-foot"><button id="deskFold">Collapse all</button><span id="treeUnit"></span></div>
      </aside>
      <div id="deskSheet">
        <div class="sheet-title"><h2>Cost lines <span id="deskCount"></span></h2><select id="deskColumns" aria-label="Visible cost line columns">
        <option value="cost">Cost &amp; uncertainty</option><option value="schedule">Dates &amp; phasing</option><option value="all">All columns</option></select></div>
        <div id="deskTable"></div>
        <div id="noLines" hidden></div>
        <section id="liveProfile" aria-label="Live point estimate"></section>
      </div>
    </div>`;
  move("#deskEdit","btnAddRow","btnUndo","btnRedo");
  move("#deskTable","linesCard");
  $("#linesCard").open=true;
  $("#linesCard>summary").hidden=true;
  move("#drawers","scenarioCard","varsCard","inflationCard","riskRegisterCard","wbsLibraryCard");
  let exampleTarget=$("#btnExampleLoadLcc");
  /* CASE companion start */
  exampleTarget=setupCaseReference();
  /* CASE companion end */
  if(exampleTarget.id==="btnExampleLoadLcc"){
    const note=document.createElement("p");
    note.className="hint";
    note.textContent="This training demo keeps its saves separate from the full CASE edition. Reset saved data clears this demo’s records only.";
    $("#scenarioCard .cardBody").append(note);
  }
  move("#deskConfig","settingsRow","corrRationaleWrap","layersWrap","btnDefaults","btnReset");
  const assign=document.createElement("form");
  assign.id="directAssign";
  assign.hidden=true;
  assign.innerHTML='<label>Assign selected lines to WBS <input id="assignCode" required maxlength="120" placeholder="e.g. 1.2.3"></label><button class="primary" type="submit">Apply code</button>';
  assign.onsubmit=e=>{
    e.preventDefault();
    const code=$("#assignCode").value.trim();
    if(!code || code.split(".").some(k=>!k.trim())){
      $("#assignCode").setCustomValidity("Enter a WBS code without empty levels.");
      $("#assignCode").reportValidity();
      return;
    }
    applyWbsToSelected(code);
  };
  $("#wbsLibraryCard .cardBody").prepend(assign);
  $("#assignCode").oninput=e=>e.target.setCustomValidity("");
  $("#bulkAssignWbs").addEventListener("click",()=>{
    assign.hidden=false;
    $("#assignCode").focus();
    $("#assignCode").select();
  });
  $("#bulkClearSel").addEventListener("click",()=>assign.hidden=true);

  $("#settingsDesk summary").textContent="Run settings and uncertainty layers";
  $("#inBudget").setAttribute("aria-describedby","budgetText");
  $("#panel-checks").insertAdjacentHTML("beforeend",'<details id="desk-developer"><summary>Input checklist and developer details</summary></details>');
  move("#desk-developer","healthDetails","diagCard","selfTestCard");
  move("#panel-compare","reconcileCard","compareCard");
  $("#reconcileCard summary").textContent="Reconcile editable scenarios · isolated point estimate changes";
  $("#desk-charts").innerHTML='<div id="plots"></div><div id="decisionTools"></div>';
  move("#decisionTools","briefingToolsCard");
  move("#panel-charts","cardOutputs");
  $("#cardOutputs").classList.remove("hidden");
  $("#cardOutputs > .cardHeader h2").textContent="Run tables & analysis";
  $("#cardOutputs .charts").prepend($("#chartCdfCard"));
  $("#summaryGrid").prepend($("#statPE"));
  $("#plots").prepend($("#summaryGrid"));
  setupCharts();
  // Former jump controls remain as compatibility targets for stored walkthroughs.
  document.querySelectorAll(".app > :not(#desk)").forEach(el=>el.hidden=true);
  for(const [id] of deskTabs){
    const tab=$("#tab-"+id);
    tab.addEventListener("click",()=>deskTab(id));
    tab.addEventListener("keydown",e=>{
      const keys=["ArrowLeft","ArrowRight","Home","End"];
      if(!keys.includes(e.key))return;
      e.preventDefault();
      const index=deskTabs.findIndex(([k])=>k===id);
      const next=deskTabs[e.key==="Home"?0:e.key==="End"?4:(index+(e.key==="ArrowRight"?1:4))%5][0];
      deskTab(next);$("#tab-"+next).focus();
    });
  }
  for(const button of wrapper.querySelectorAll("[data-drawer]")){
    button.setAttribute("aria-controls",button.dataset.drawer);
    button.addEventListener("click",()=>{
      const examples=button.id==="deskExamples";
      deskDrawer(button.dataset.drawer,!examples);
      if(examples){
        exampleTarget.focus();
        exampleTarget.scrollIntoView({block:"center"});
      }
    });
  }
  for(const drawer of $("#drawers").children){
    drawer.open=false;
    drawer.addEventListener("toggle",()=>{
      if(drawer.open)for(const sibling of $("#drawers").children)if(sibling!==drawer)sibling.open=false;
      drawer.hidden=!drawer.open;
      for(const button of wrapper.querySelectorAll("[data-drawer]")){
        if(button.dataset.drawer===drawer.id)button.setAttribute("aria-expanded",String(drawer.open));
      }
    });
    drawer.hidden=true;
  }
  $("#drawers").addEventListener("keydown",e=>{
    if(e.key==="Escape"){
      const top=$("#drawers>details[open]");
      if(!top)return;
      top.open=false;wrapper.querySelector('[data-drawer="'+top.id+'"]')?.focus();
    }
  });
  $("#workspaceHealth").addEventListener("click",e=>{e.stopImmediatePropagation();deskTab("checks");},true);
  $("#deskSearch").addEventListener("keydown",e=>{
    if(e.key==="Enter"){
      e.preventDefault();
      $("#linesTbody tr:not([hidden]) [data-k=name]")?.focus();
    }
  });
  $("#deskSearch").addEventListener("input",()=>{desk.branch="";deskRefresh()});
  $("#deskColumns").addEventListener("change",e=>deskColumns(e.target.value));
  $("#deskAll").onclick=()=>deskSelectBranch("");
  $("#deskMissing").onclick=()=>deskSelectBranch("UNASSIGNED");
  $("#deskFold").onclick=()=>{
    const folded=desk.folded.size;
    desk.folded.clear();
    if(!folded)for(const line of state.lines)for(const k of wbsPrefixes(line.wbs).slice(0,-1))desk.folded.add(k);
    deskRefresh();
  };
  $("#branchRows").addEventListener("keydown",deskTreeKeys);
  $("#linesTbody").addEventListener("keydown",deskGridKeys);
  $("#btnAddRow").addEventListener("click",()=>deskLine(state.lines.at(-1)?.id));
  $("#linesTbody").addEventListener("focusout",()=>deskSchedule());
  $("#linesTbody").addEventListener("focusin",e=>{desk.line=e.target.closest("tr")?.dataset.id;});
  $("#btnRun").addEventListener("click",()=>{if (!tour.active && !$("#drawers :focus"))for(const d of $("#drawers").children)d.open=false;});
  document.addEventListener("case:pin",()=>{if(desk.active==="charts") renderDeskCharts();});
  desk.ready=true;
  setupGuidance(wrapper);
  deskColumns("cost");
  deskTab("inputs");
  setupAppearance(wrapper);
  setupSizing(wrapper);
  setupRiskInputs(wrapper);
  setupLineFit(wrapper);
  // Contextual links live outside the original app and require a complete DOM.
  initTooltips();
  renderDeskCharts();
  docsCheck(true);
}
function deskColumns(name){
  desk.columns=name;
  $("#deskColumns").value=name;
  $("#linesTable").dataset.view=name;
}
function deskDrawer(id,toggle=false){
  const node=document.getElementById(id);
  if(!node)return;
  const wasInputs=desk.active==="inputs";
  if(!wasInputs)deskTab("inputs");
  const opening=!(toggle&&wasInputs&&node.open);
  for(const d of $("#drawers").children){
    d.open=opening&&d===node;
    d.hidden=!d.open;
  }
  if(opening){
    if(id==="settingsDesk"){state.uiPrefs.showAdvanced=true;applyAdvancedUI();}
    if(id==="inflationCard")renderInflationEditor();
    if(id==="scenarioCard" && !tour.active)refreshScenarioUI();
    node.querySelector("summary")?.focus({preventScroll:true});
  }
}
function deskReveal(node){
  if(!desk.ready || !node)return;
  const panel=node.closest('[role="tabpanel"]');
  if(panel?.id && panel.hidden)deskTab(panel.id.slice(6));
  const drawer=node.closest("#drawers>details");
  if(drawer)deskDrawer(drawer.id);
  if(node.closest("#linesTable") && node.offsetWidth===0)deskColumns("all");
  for(let p=node;p;p=p.parentElement){
    if(p.tagName==="DETAILS")p.open=true;
    if(p.classList.contains("collapsed")&&p.classList.contains("collapsible"))toggleRightCard(p.id);
  }
}
function deskOpen(id){
  const el=document.getElementById(id);
  if(!el)return;
  deskReveal(el);
  const target=el.matches("input,button,select,textarea,summary")?el:el.querySelector("summary,button,input,select")||el;
  target.scrollIntoView({block:"nearest",inline:"nearest"});
  target.focus({preventScroll:true});
}
function deskTab(id){
  if(!desk.ready || !deskTabs.some(([k])=>k===id))return;
  desk.active=id;
  for(const [name] of deskTabs){
    const on=name===id,tab=$("#tab-"+name);
    tab.setAttribute("aria-selected",String(on));tab.tabIndex=on?0:-1;
    $("#panel-"+name).hidden=!on;
    if(on)tab.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
  }
  if(id==="inputs")deskRefresh();
  if(id==="fiscal")renderFiscal();
  if(id==="compare")renderComparison();
  if(id==="checks")renderChecks();
  if(id==="charts" && typeof renderDeskCharts==="function")renderDeskCharts();
  window.scrollTo(0,0);
}
function deskLine(id){
  const tr=[...$("#linesTbody").rows].find(el=>el.dataset.id===id);
  if(!tr)return;
  deskSelectBranch("");
  deskTab("inputs");
  for(const d of $("#drawers").children)d.open=false;
  selectOnlyLineId(id);
  const name=tr.querySelector("[data-k=name]");
  name.focus({preventScroll:true});name.select();name.scrollIntoView({block:"center",inline:"nearest"});
}
function deskSchedule(){
  if(!desk.ready || desk.frame)return;
  desk.frame=requestAnimationFrame(()=>{
    desk.frame=0;
    $("#deskStatus").classList.toggle("stale",$("#runStamp").textContent.includes("Edited since run"));
    if(desk.active==="inputs")deskRefresh();
  });
}
function deskSelectBranch(key){
  desk.branch=key;
  $("#deskSearch").value="";
  deskRefresh();
}
function deskTreeKeys(e){
  const keys=["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Home","End"];
  if(!keys.includes(e.key))return;
  e.preventDefault();
  const rows=[...$("#branchRows").children],i=rows.indexOf(e.target);
  if(i<0)return;
  const code=rows[i].dataset.key;
  const fold=e.key==="ArrowLeft";
  if((fold||e.key==="ArrowRight")&&rows[i].hasAttribute("aria-expanded")&&desk.folded.has(code)!==fold){
    if(fold)desk.folded.add(code);else desk.folded.delete(code);
    deskRefresh();
  }else{
    const j=e.key==="Home"?0:e.key==="End"?rows.length-1:i+((fold||e.key==="ArrowUp")?-1:1);
    if(rows[j]){rows[i].tabIndex=-1;rows[j].tabIndex=0;rows[j].focus();}
  }
}
function deskGridKeys(e){
  if(!e.altKey || !["ArrowDown","ArrowUp","ArrowRight","ArrowLeft"].includes(e.key))return;
  e.preventDefault();
  const tr=e.target.closest("tr"),td=e.target.closest("td");
  const rows=[...$("#linesTbody").rows].filter(r=>!r.hidden);
  const visible=r=>[...r.cells].filter(c=>c.offsetWidth);
  const dx=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0;
  const dy=e.key==="ArrowDown"?1:e.key==="ArrowUp"?-1:0;
  const next=rows[rows.indexOf(tr)+dy];
  if(!next)return;
  const cells=visible(next);
  for(let i=visible(tr).indexOf(td)+dx;i>=0&&i<cells.length;i+=dx){
    const focus=cells[i].querySelector("input:not(:disabled),select,button:not(:disabled)");
    if(focus){focus.focus();break;}
    if(dx===0)break;
  }
}

function deskRefresh(){
  refreshDeskHealth();
  let profile,error;
  try{
    if(state.lines.some(l=>l.baseMode!=="FORMULA"&&(l.baseCost==null||l.baseCost==="")))throw Error("Enter a base cost for every numeric line.");
    profile=fiscalProfile();
  }catch(e){error=e.message;}
  $("#directAssign").hidden=!state.ui?.wbsAssignMode || !state.ui?.selectedLineIds?.length;
  const tree=$("#branchRows"), search=$("#deskSearch").value.toLowerCase().trim();
  const titleFor=code=>getWbsTemplate(state.wbsTemplateId)?.nodesByKey?.get(code)?.title?.replace(/ 1\.\.\.n \(Specify\)/g,"")||"";
  const rows=profile?.rows||state.lines.map(l=>({...l,wbs:wbsPrefixes(l.wbs).at(-1)}));
  const groups=profile?.groups.wbs||fiscalGroups(rows,[],"wbs");
  const index=new Map(groups.map(g=>[g.key,g]));
  if(!index.has(desk.branch))desk.branch="";
  const matching=new Set();
  const included=new Set();
  const records=new Map();
  for(const r of rows){
    const path=wbsPrefixes(r.wbs);
    records.set(r.id,r);
    if(!search||[r.name,r.appn,r.wbs,...path.map(titleFor)].join(" ").toLowerCase().includes(search)){
      for(const k of path)matching.add(k);
      if(!desk.branch||path.includes(desk.branch))included.add(r.id);
    }
  }
  const picked=rows.filter(r=>included.has(r.id));
  const visible=picked.filter(r=>!r.risk).length;
  $("#deskCount").textContent=visible===state.lines.length?String(visible):visible+" / "+state.lines.length;
  $("#deskAll").textContent="All lines  ·  "+state.lines.length;
  $("#deskAll").setAttribute("aria-pressed",String(!desk.branch&&!search));
  const missing=index.get("UNASSIGNED")?.members.length||0;
  $("#deskMissing").textContent=missing+" unassigned";
  $("#deskMissing").disabled=!missing;
  $("#deskMissing").setAttribute("aria-pressed",String(desk.branch==="UNASSIGNED"));
  $("#deskFold").textContent=desk.folded.size?"Expand all":"Collapse all";
  $("#treeUnit").textContent=state.settings.outputBasis+" USD";
  $("#workspaceName").title=$("#workspaceName").textContent;
  const focused=tree.contains(document.activeElement)?document.activeElement.dataset.key:null;
  const previous=tree.scrollTop;
  const frag=document.createDocumentFragment();
  const parents=new Set(groups.flatMap(g=>g.parents));
  const money=v=>profile?fiscalMoney(v):"—";
  const treeMoney=v=>profile && money(v).length>10 ? fmtMoney(v) : money(v);
  let selected;
  for(const g of groups){
    const k=g.key;
    if(!matching.has(k)||(!search&&g.parents.some(p=>desk.folded.has(p))))continue;
    const button=document.createElement("button");
    button.dataset.key=k;
    const title=k==="UNASSIGNED"?"Unassigned":titleFor(k);
    const label=k==="UNASSIGNED"?title:k+(title?"  "+title:"");
    const direct=g.direct.length?fiscalSum(g.direct.map(r=>r.total)):null;
    button.setAttribute("role","treeitem");
    button.setAttribute("aria-level",g.depth+1);
    button.setAttribute("aria-selected",String(desk.branch===k));
    button.style.setProperty("--depth",Math.min(g.depth,6));
    button.title=label+" · Direct "+(direct===null?"—":money(direct))+" · Roll-up "+money(g.total);
    button.setAttribute("aria-label",button.title);
    button.tabIndex=-1;
    const expanded=!!search||!desk.folded.has(k);
    if(parents.has(k))button.setAttribute("aria-expanded",String(expanded));
    button.innerHTML=`<span><b>${parents.has(k)?(expanded?"⌄":"›"):""}</b>${escapeHtml(label)}</span><span>${direct===null?"—":treeMoney(direct)}</span><span>${treeMoney(g.total)}</span>`;
    button.onclick=e=>{
      if(e.target.tagName==="B"&&parents.has(k)){
        if(expanded)desk.folded.add(k);else desk.folded.delete(k);
        deskRefresh();
      }else deskSelectBranch(desk.branch===k?"":k);
    };
    frag.append(button);
    if((focused||desk.branch)===k)selected=button;
  }
  tree.replaceChildren(frag);
  const first=selected||tree.firstElementChild;
  if(first){first.tabIndex=0;if(focused)first.focus({preventScroll:true});}
  tree.scrollTop=previous;
  const trs=[...$("#linesTbody").rows];
  for(const tr of trs){
    const active=tr.contains(document.activeElement);
    tr.hidden=!included.has(tr.dataset.id)&&!active;
    const r=records.get(tr.dataset.id);
    tr.classList.toggle("noCode",r?.wbs==="UNASSIGNED");
    const inspect=tr.querySelector("[data-act=trace]");
    if(inspect)inspect.title="Assumptions, sources and equation for "+r?.name;
    const select=tr.querySelector('[data-k="dist"]');
    if(select){
      select.title=distSemantics(select.value).long;
      const labels={PERT:"PERT",TRI:"Triangular",DET:"Fixed",NORM:"Normal",LOGN_Q:"Logn fit",LOGN:"Logn base",UNIF:"Uniform"};
      for(const option of select.options){
        if(!labels[option.value] || option.textContent===labels[option.value])continue;
        option.title=option.textContent;
        option.textContent=labels[option.value];
      }
    }
    const name=tr.querySelector('[data-k="name"]');
    if(name)name.title=name.value;
  }
  const visibleRows=trs.filter(t=>!t.hidden);
  const nsel=visibleRows.filter(t=>t.querySelector(".rowSelect")?.checked).length;
  $("#linesSelAll").checked=!!visibleRows.length&&visibleRows.length===nsel;
  $("#linesSelAll").indeterminate=nsel>0&&nsel<visibleRows.length;
  $("#linesSelAll").title="Select visible lines";
  $("#linesSelAll").setAttribute("aria-label","Select visible lines");
  $("#noLines").hidden=!!visibleRows.length;
  $("#noLines").textContent=state.lines.length?"No matching cost lines. Choose All lines to reset the filter.":"Add a cost line or open a scenario to begin.";
  const box=$("#liveProfile");
  if(!profile){
    box.textContent="Point estimate unavailable · "+error;
    return;
  }
  const total=fiscalSum(picked.map(r=>r.total));
  const annual=profile.years.map((fy,i)=>({fy,amount:fiscalSum(picked.map(r=>r.amounts[i]))}));
  const peak=Math.max(...annual.map(r=>r.amount),1);
  const scope=search||desk.branch?"Filtered point estimate":"Program point estimate";
  box.innerHTML=`<div class="profile-top"><div><h3>${scope} <span>${escapeHtml(String(profile.basis))} USD · Base ${escapeHtml(String(profile.base))}</span></h3><strong>${money(total)}</strong></div>
    <button id="openFiscal">FY Profile &nbsp; →</button></div>
    <div id="yearStrip" role="region" tabindex="0" aria-label="Working point estimate by fiscal year">${annual.map(y=>`<div><span>${escapeHtml(y.fy)}</span><div><i style="width:${100*y.amount/peak}%"></i></div><strong>${money(y.amount)}</strong></div>`).join("")}</div>
    <div class="live-foot">${picked.some(r=>r.risk)?"Includes expected discrete risk. ":""}${profile.issues.length?'<button id="reviewGaps">Review '+profile.issues.length+' missing index '+(profile.issues.length===1?'level':'levels')+'</button>':""}<span>Updated from current inputs</span></div>`;
  $("#openFiscal").onclick=()=>{fiscalView.mode="point";deskTab("fiscal");};
  if($("#reviewGaps"))$("#reviewGaps").onclick=()=>deskOpen("inflationCard");
}

/* CASE companion start */
// The companion data stays separate. A hosted import is previewed before replacement.
function setupCaseReference(){
  $("#deskExamples").textContent="Examples & reference reports";
  const hosted=/^https?:$/.test(location.protocol);
  const base=new URL("case-reference-example/",hosted ? location.href : "https://pcasey5216.github.io/");
  const section=document.createElement("div");
  section.id="caseReference";
  section.innerHTML=`<div class="ref-text"><strong>CASE reference example</strong>
    <div class="muted">Check a working estimate in constant FY2024 dollars across 23 fiscal years. The companion reports show the published example results.</div>
    <div id="referenceStatus" role="status"></div></div>
    <div class="ref-links">
      <button id="referencePreview" type="button">Preview working estimate</button>
      <a id="referenceReconciliation">Reconciliation &amp; downloads</a>
      <a id="referenceReports">Seven example reports</a>
    </div>`;
  $("#scenarioCard .cardBody").append(section);
  for(const [id,file] of [["referenceReconciliation","Estimate-reconciliation.html"],["referenceReports","Example-POST-reports.html"]]){
    const link=document.getElementById(id);
    link.href=new URL(file,base).href;
    link.target="_blank";
    link.rel="noopener noreferrer";
  }
  const preview=$("#referencePreview"),status=$("#referenceStatus");
  if(!hosted){
    preview.hidden=true;
    status.textContent="Online links · Use Import for a downloaded model.";
    return $("#referenceReconciliation");
  }
  preview.onclick=async()=>{
    preview.disabled=true;
    status.textContent="Opening preview…";
    const request=new AbortController();
    const timer=setTimeout(()=>request.abort(),15000);
    try{
      const response=await fetch(new URL("Working-estimate-example.case.json",base),{
        signal:request.signal,mode:"same-origin",credentials:"omit",redirect:"error"
      });
      if(!response.ok)throw Error("Reference unavailable");
      const blob=await response.blob();
      if(!checkImportFile(blob))throw Error("Invalid reference size");
      const example=JSON.parse(await blob.text());
      checkImportData(example);
      if(example?.type!=="CASE_SCENARIO_PACKAGE")throw Error("Unexpected reference file");
      status.textContent="";
      if(!$("#scenarioCard").open || desk.active!=="inputs" || importPending)return;
      prepareImportFromJSON(example);
      showImportPreview();
    }catch{
      status.textContent="Preview unavailable. Download the working estimate from Reconciliation and use Import.";
    }finally{
      clearTimeout(timer);
      preview.disabled=false;
    }
  };
  return preview;
}
/* CASE companion end */
