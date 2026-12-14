// Guided paths use mounted workspace controls. Navigating a tour never edits the model.
function workspaceTour(mode, presenter){
  const step=(el,title,text,tab,other={})=>({el,title,text,tab,...other});
  const input=(el,title,text,other)=>step(el,title,text,"inputs",other);
  const scenario=input("#deskScenario","Open an estimate","Use the scenario name to load a named model or start with the current estimate. Use fictional data only.");
  const save=input("#btnScenarioSaveAs","Save a named copy","Save As creates a version of the working inputs in this browser. Duplicate it before testing changes.");
  const pack=input("#btnPackExport","Keep an editable copy","Choose Export Package to back up the working estimate. Include documentation for a full backup. Review all fields before sharing.");
  const lines=input("#deskSearch","Find a cost line","Search by WBS code, appropriation or name. Choose All lines to remove the filter.");
  const direct=input("#structure","Read direct and rolled-up costs","Direct is the cost assigned at a code. Roll-up adds its descendants. Count each cost only once.");
  const unassigned=input("#deskMissing","Find unassigned lines","These lines count toward the program total. Assign the right code before relying on branch totals.");
  const add=input("#btnAddRow","Add a line","Use Add line for a new element of work. Enter a name, WBS code, appropriation and base-year cost.");
  const columns=input("#deskColumns","Choose the visible fields","Cost & uncertainty shows amounts and distributions. Dates & phasing shows timing. Choose All columns to review both.");
  const edit=input("#linesTableWrap","Review a cost","Use Edit for an equation or change a numeric base cost. Inspect shows the basis and supporting notes. Use Alt and the arrow keys to move between editable cells.");
  const bulk=input("#linesTableWrap","Change selected rows","Use the row checkboxes to reveal bulk actions. Check the selection count before assigning codes, duplicating or deleting.");
  const years=step("#desk-fiscal","Trace annual amounts","Select a working amount to inspect its input. Check the basis, annual or cumulative view and selected grouping. Run means describe the last completed estimate.","fiscal");
  const settings=input("#inIterations","Check run settings","Choose the trial count, sampling method and seed. Keep these fixed when isolating the effect of an edit.");
  const layers=input("#layersWrap","Check the layers","Review cost and variable uncertainty separately. Check whether the same risk appears in a line, the schedule case and the register.");
  const risk=input("#btnAddRisk","Describe a discrete event","For each mitigation case, estimate the chance of occurrence and the conditional cost in BY dollars. Review the weighted mean and shares across WBS and FY.");
  const corr=input("#inCorrMode","Model shared exposure","Global uses one latent coefficient. Groups allows separate settings within A, B and C. A shared variable can already link costs.");
  const matrix=input("#btnCorrDetails","Review the implied relationships","Open Correlation details to check the matrix. Document your evidence. Close the dialog to continue.");
  const check=step("#desk-checks","Resolve findings","Follow each blocking error to the affected input. Warnings permit a run but can affect the interpretation.","checks");
  const run=step("#btnRun","Run the estimate","Choose Run estimate to calculate the current model. Later edits mark results stale until a new run succeeds.");
  const freshRun={...run,gateText:"Complete a new estimate to continue. Correct blocking inputs in Diagnostics if needed.",
    pre(){this.beforeId=state.lastMeta?.runId;},
    waitForState(){return !!state.lastMeta?.runId && state.lastMeta.runId!==this.beforeId && diag.lastRunOk && !activeSimulation;}};
  const plot=step("#plotKind","Read the distribution","After running, choose S-curve for the share of simulated totals at or below each cost. Distribution groups costs into ranges. View data opens the matching table.","charts");
  const budget=step("#inBudget","Check a funding target","Enter a total in the run’s dollar basis. Read the count of covered trials. The ≥80% floor may differ from the displayed P80.","charts");
  const drivers=step('[data-plot="rank"]',"Investigate association","Select Drivers to screen for lines whose ranks move with total cost. Shared inputs can influence several lines. Check the assumptions before drawing a causal conclusion.","charts");
  const convergence=step("#runTables > summary","Check stability","Expand Run tables, WBS roll-ups and convergence. Compare P50 and P80 over checkpoints and repeat with another seed.","charts");
  const pin=step("#desk-compare","Compare completed runs","Pin a completed baseline, then change one assumption and rerun. Check the candidate’s seed, basis and layers before interpreting deltas.","compare");
  const reconcile=step("#reconcileCard > summary","Reconcile editable inputs","Capture a baseline here to analyze deterministic differences. Each isolated effect changes one input against that baseline.","compare");
  const summary=step("#decisionSummaryDownload","Share an aggregate summary","After a run, Download summary only omits the editable model. Even aggregate figures can be sensitive. The full decision report embeds the estimate.","charts");
  const help=step("#btnHelp","Continue learning","Finish this tour, then open Help for worked examples, methods and the glossary.");
  const schedule=input("#deskColumns","Review dates and phasing","Choose Dates & phasing to see each line’s schedule. The federal FY starts October 1. Both end dates and start dates count.");
  const phase=input("#linesTableWrap","Check the fiscal split","Open Phasing on a line to review the weights. Partial fiscal uses covered days. Custom FY uses your weights. Close the editor to continue.",{columns:"schedule"});
  const costDist=input("#linesTableWrap","Explain the line distribution","Check how each distribution uses Low % and High %. A normal line can exceed those values. A fitted lognormal uses P10 and P90.",{columns:"cost"});
  const quick=[scenario,lines,edit,years,run,plot,budget,pin,summary,help];
  // The offline diagnostic sandbox has no mounted worksheet. Use shared input controls for its target checks.
  const guided=desk.ready?[scenario,save,lines,add,columns,edit,costDist,phase,years,settings,layers,check,run,plot,budget,drivers,pin,summary,pack]:
    [save,pack,add,edit,settings,layers,corr,matrix,run,help];
  const walkthrough=[settings,layers,check,run,years,plot,budget,drivers,convergence,pin,reconcile,summary,pack];
  const taskCorr=presenter.slice(3,8);
  const paths={quick,guided_setup:guided,lines:[lines,add,edit,columns,costDist,bulk],
    wbs:[direct,unassigned,bulk,input("#wbsLibraryCard > summary","Choose a WBS code","Use the library to find a code, or apply one to selected lines. Review any starter lines before adding them."),years],
    schedule:[schedule,phase,years,input("#inflationCard > summary","Check the spending-year factors","In TY dollars the selected appropriation drives each year’s index ratio. Review missing or provisional levels.")],
    risk:[costDist,risk,layers,corr,matrix],results:[run,plot,budget,years,drivers,convergence,summary],
    task_runexport:[edit,check,freshRun,budget,summary,pack],
    task_scenarios:[scenario,save,reconcile,pack,step("#btnImport","Verify the handoff","Import previews a supported file. Confirm its contents before replacing your working estimate. Keep other scenarios and run evidence separately.")],
    task_corrimpact:[corr,...taskCorr,pin],review:walkthrough,review_walkthrough:walkthrough,presenter_demo:presenter};
  return paths[mode] || quick;
}

function prepareGuidanceStep(step){
  if(!desk.ready)return;
  if(step.tab && desk.active!==step.tab)deskTab(step.tab);
  if(step.columns)deskColumns(step.columns);
  // A previously opened drawer can occupy the entire phone viewport.
  if(step.tab==="inputs" && !$(step.el)?.closest("#drawers")){
    for(const drawer of $("#drawers").children){ drawer.open=false;drawer.hidden=true; }
  }
}
function chooseGuideTopic(id,options={}){
  const content=$("#helpContent"), toc=$("#helpToc");
  const topic=Array.from(content.querySelectorAll(".helpSection")).find(el=>el.id===id) || $("#help-quickstart");
  for(const s of content.querySelectorAll(".helpSection"))s.hidden=s!==topic;
  for(const b of toc.querySelectorAll(".helpTocItem")){
    const on=b.dataset.helpNav===topic.id;
    b.classList.toggle("active",on);
    if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");
  }
  const results=$("#helpMatches");
  if(results)results.hidden=true;
  updateHelpSectionBtnLabel(topic.id);
  if(options.persist)storageAccess.write("CET_helpLastSectionId",topic.id);
  if(options.closeToc)closeHelpToc();
  if(options.scroll){
    content.scrollTop=0;
    const row=toc.querySelector("[aria-current]");
    if(row && !isHelpMobile())row.scrollIntoView({block:"nearest",behavior:"instant"});
    if(!diagnosticChild)content.focus({preventScroll:true});
  }
}
function searchGuide(raw){
  const holder=$("#helpMatches"), content=$("#helpContent");
  if(!holder)return;
  const norm=s=>s.toLowerCase().replace(/[\u2010-\u2015-]/g," ").replace(/\s+/g," ").trim();
  const q=norm(raw);
  const items=Array.from($("#helpToc").querySelectorAll(".helpTocItem"));
  const current=$("#helpToc .active")?.dataset.helpNav;
  const action=(title,fn)=>{
    const b=document.createElement("button");
    b.type="button";b.textContent=title;b.onclick=fn;
    holder.append(b);
  };
  holder.replaceChildren();
  if(!q){chooseGuideTopic(current);content.scrollTop=0;return;}
  const hits=[];
  for(const b of items){
    const s=document.getElementById(b.dataset.helpNav);
    s.hidden=true;
    const title=b.textContent;
    const text=s.id==="help-glossary"?Object.values(getCaseGlossary()).map(v=>[v.label,v.definition,...v.aliases||[]].join(" ")).join(" "):s.textContent;
    if(norm(title+" "+text).includes(q)) hits.push({title,s});
  }
  const status=document.createElement("p");
  status.setAttribute("role","status");
  status.textContent=hits.length?hits.length+" matching "+(hits.length===1?"topic":"topics"):"No topics found. Try P80, WBS or risk.";
  holder.append(status);
  for(const {s,title} of hits)action(title,()=>{
    $("#helpSearch").value="";
    chooseGuideTopic(s.id,{scroll:true,persist:true});
    if(s.id==="help-glossary")window.CASE_openGlossarySearch?.(raw);
    if(s.id==="help-mathref" && $("#mathRefSearch")){
      $("#mathRefSearch").value=raw;$("#mathRefSearch").dispatchEvent(new Event("input"));
    }
  });
  action("Clear search",()=>{$("#helpSearch").value="";searchGuide("");$("#helpSearch").focus();});
  holder.hidden=false;
  content.scrollTop=0;
}

function initMathReferenceSystem(){
  const section=$("#help-mathref");
  if(!section||section.dataset.bound)return;
  section.dataset.bound="yes";
  const body=$("#mathRefBody"), status=$("#mathStatus"), search=$("#mathRefSearch");
  const all=[...body.querySelectorAll(".mathBlock")], buttons=[...$("#mathRefNav").querySelectorAll("button")];
  const setActive=id=>buttons.forEach(b=>{
    b.classList.toggle("active",b.dataset.mathNav===id);
    if(b.dataset.mathNav===id)b.setAttribute("aria-current","location");else b.removeAttribute("aria-current");
  });
  const selectBlock=id=>{
    const el=all.find(block=>block.id===id);
    if(!el || el.hidden)return;
    setActive(id);
    el.scrollIntoView({block:"start",behavior:"instant"});
    body.focus({preventScroll:true});
  };
  const copy=async chosen=>{
    const text=chosen.map(el=>[...el.querySelectorAll("h4,p")].map(n=>n.textContent).join("\n\n")).join("\n\n");
    try{await navigator.clipboard.writeText(text);status.textContent=chosen.length===1?"Section copied.":"All methods copied.";}
    catch{status.textContent="Clipboard unavailable. Select and copy the methods text directly.";}
  };
  for(const b of buttons)b.onclick=()=>selectBlock(b.dataset.mathNav);
  for(const el of all)el.querySelector("[data-copy-math]").onclick=()=>copy([el]);
  $("#btnMathCopyAll").onclick=()=>copy(all);
  search.addEventListener("input",()=>{
    const q=search.value.trim().toLowerCase();
    all.forEach((el,i)=>{el.hidden=buttons[i].hidden=!el.textContent.toLowerCase().includes(q);});
    const first=all.find(el=>!el.hidden);
    status.textContent=first?"":"No matching methods. Try a shorter search.";
    setActive(first?.id);body.scrollTop=0;
  });
  body.addEventListener("scroll",()=>{
    const top=body.getBoundingClientRect().top+20;
    const first=all.find(el=>!el.hidden && el.getBoundingClientRect().bottom>top);
    if(first && body.scrollHeight-body.scrollTop-body.clientHeight>2)setActive(first.id);
  },{passive:true});
  setActive(all[0].id);
}
function openMathReference(anchorId){
  openHelp("help-mathref");
  const search=$("#mathRefSearch");
  search.value="";search.dispatchEvent(new Event("input"));
  const button=[...$("#mathRefNav").querySelectorAll("button")].find(b=>b.dataset.mathNav===anchorId);
  requestAnimationFrame(()=>button?.click());
}
function setupGuidance(wrapper){
  // Bind the worksheet's question marks before anyone opens the Help menu.
  wireMathLinkTriggers();
  ensureHelpBindings();
  for(const link of wrapper.querySelectorAll('[data-math-link][role="button"]')){
    link.setAttribute("aria-label",link.title || "Open calculation method");
  }
  const menu=wrapper.querySelector("#tourMenu"), trigger=$("#btnTour"), panel=menu.querySelector(".menuPanel");
  const entries=Array.from(panel.querySelectorAll("button"));
  const place=()=>{
    if(!menu.open)return;
    const rect=trigger.getBoundingClientRect();
    panel.style.right=Math.max(8,innerWidth-rect.right)+"px";
    panel.style.top=Math.max(6,Math.min(rect.bottom+6,innerHeight-190))+"px";
    panel.style.maxHeight=Math.max(100,innerHeight-parseFloat(panel.style.top)-10)+"px";
  };
  trigger.setAttribute("aria-haspopup","menu");
  trigger.setAttribute("aria-expanded","false");
  menu.addEventListener("toggle",()=>{trigger.setAttribute("aria-expanded",String(menu.open));place();});
  menu.addEventListener("keydown",e=>{
    if(e.key==="Escape" && menu.open){e.preventDefault();menu.open=false;trigger.focus();return;}
    if(!["ArrowUp","ArrowDown","Home","End"].includes(e.key))return;
    e.preventDefault();
    menu.open=true;place();
    const i=entries.indexOf(document.activeElement),n=entries.length;
    const next=e.key==="Home"?0:e.key==="End"?n-1:e.key==="ArrowUp"?(i<0?n-1:(i+n-1)%n):(i+1)%n;
    entries[next].focus();
  });
  document.addEventListener("pointerdown",e=>{if(!menu.contains(e.target))menu.open=false;});
  document.addEventListener("focusin",e=>{if(!menu.contains(e.target))menu.open=false;});
  window.addEventListener("resize",place);
  window.addEventListener("scroll",place,{passive:true});
  const content=$("#helpContent"), search=$("#helpSearch");
  content.setAttribute("role","region");content.setAttribute("aria-label","Help article");
  search.addEventListener("keydown",e=>{
    if(e.key==="Enter" && !$("#helpMatches").hidden){e.preventDefault();$("#helpMatches button")?.click();}
  });
  // Close just the mobile topic list on the first Escape, then Help itself.
  window.addEventListener("keydown",e=>{
    if(e.key==="Escape" && isHelpOpen() && $("#helpToc").classList.contains("open")){
      e.stopImmediatePropagation();e.preventDefault();closeHelpToc();$("#btnHelpTocToggle").focus();
    }
  },true);
  $("#btnHelpTocToggle").addEventListener("click",()=>queueMicrotask(()=>{
    if($("#helpToc").classList.contains("open"))$("#btnHelpTocClose").focus();
  }));
  $("#btnHelpTocClose").addEventListener("click",()=>$("#btnHelpTocToggle").focus());
  $("#tourGateHint").setAttribute("role","status");
  $("#tourJump").onclick=()=>{
    const focus=tour._focusEl;
    if(!focus)return;
    const query="input:not(:disabled),select:not(:disabled),button:not(:disabled),summary,[tabindex='0']";
    const target=focus.matches(query)?focus:Array.from(focus.querySelectorAll(query)).find(isVisible);
    (target||focus).scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
    if(target)target.focus({preventScroll:true});
  };
  document.addEventListener("keydown",e=>{
    if(!tour.active || e.key!=="F6" || isHelpOpen() || $("#tourCard").inert)return;
    e.preventDefault();
    if($("#tourCard").contains(document.activeElement))$("#tourJump").click();
    else $("#tourTitle").focus({preventScroll:true});
  });
}
