// Reuse the run gate's result on each edit. Tree redraws and status updates
// need counts only, without reevaluating formulas or phasing the model again.
let deskValidation;
function writeDeskHealth(findings){
  const badge=document.getElementById("workspaceHealth");
  if(!badge) return;
  const errors=findings.error.length, warnings=findings.warn.length;
  const label=[errors && errors+" error"+(errors===1?"":"s"),warnings && warnings+" warning"+(warnings===1?"":"s")].filter(Boolean).join(" · ");
  badge.textContent=label || "Model checks passed";
  badge.classList.toggle("workspaceWarning",Boolean(label));
}
function refreshDeskHealth(validation){
  if(validation) deskValidation=validation;
  if(deskValidation && !diagnosticChild) writeDeskHealth(checkFindings(state,getLastResultsForExport(),deskValidation,true));
}

// Additional review notes never change the model or block a run.
function checkFindings(model, result, current, countsOnly=false){
  const {settings,lines,vars}=model;
  const layers=normalizeLayers(settings.layers);
  const findings={error:[],warn:[],info:[]};
  const semantics=/^(Normal distribution uses|Normal spread is|Legacy lognormal keeps)/;
  const control=(label,id)=>({label,id});
  const locate=(line,field)=>({label:"Line "+(lines.indexOf(line)+1),line,field});
  const variable=(v,field)=>({label:v.name || "Variables",id:"varsCard",variable:v,field});
  const add=(level,title,note,target)=>findings[level].push({title,note,target});
  const risk=control("Risk register","riskRegisterCard");
  const sampling=control("Run settings","inIterations");
  const corr=control("Correlation",layers.corr ? "inCorrMode" : "chkLayerCorr");
  const indices=control("Indices","inflationCard");
  if(!lines.length) add("error","This estimate has no cost lines.","Add a cost line before running.",control("Add line","btnAddRow"));

  // The legacy validation summary links the first problem per record. Recover all
  // other messages by their line or variable number, in the current model order.
  const targets=countsOnly ? null : new Map(current.items.map(item=>[item.text,item.target]));
  if(countsOnly){
    findings.error.length+=current.errors.length;
    findings.warn.length+=current.warnings.filter(text=>!semantics.test(text)).length;
  }else for(const [level,messages] of [["error",current.errors],["warn",current.warnings]]){
    for(const text of messages){
      if(semantics.test(text)){
        const code=text.startsWith("Normal") ? "NORM" : "LOGN";
        const line=lines.find(l=>l.dist===code);
        if(line) add("info",distSemantics(code).long,"Check the fit against the source bounds.",locate(line,"dist"));
        continue;
      }
      const target=targets.get(text);
      const line=lines[Number(text.match(/^Line (\d+):/)?.[1])-1] || (target?.lineId && lines.find(l=>l.id===target.lineId));
      const v=vars[Number(text.match(/^Var (\d+):/)?.[1])-1];
      let action,note;
      if(target?.type==="inflation"){
        action={...indices,appn:target.appn,fy:target.fy};
        note=level==="warn" ? "Verify the level. Gaps use the prior year on file, the next available year or 1 if neither exists."
          : "Enter a positive index to compute a valid dollar-year ratio.";
      }else if(line){
        action=locate(line,target?.field);
        note=/WBS is blank/.test(text) ? "Included in Unassigned. Choose a WBS element before briefing."
          : /date|phasing|FY weights|month/i.test(text) ? "Review the schedule before relying on the annual profile."
          : /formula/i.test(text) ? "Inspect the expression and each referenced value."
          : level==="error" ? "Correct this line before running." : "Review whether the selected distribution and inputs agree.";
      }else if(v){
        action=variable(v,target?.field);
        note="Verify the variable and any formulas that use it.";
      }else if(target?.id==="scheduleCaseEditor"){
        action=control("Schedule","scheduleCaseEditor");
        note="Review the shared slip, extension and participating lines.";
      }else if(/^Risk /.test(text)){
        action=risk;
        note="Review the active case and confirm that allocations sum to 100%.";
      }else if(/correlation|ρ/i.test(text)){
        const group=text.match(/ρ([ABC])\b|Group ([ABC])\b/);
        const field=group ? "inRho"+(group[1] || group[2]) : "inRho";
        action=layers.corr ? control("Correlation",field) : corr;
        note=layers.corr ? "Review the coefficient and number of participating lines." : "Correlation is off. Review this coefficient before enabling it.";
      }else{
        const id=/seed/i.test(text) ? "inSeed" : /base year/i.test(text) ? "inBaseYearFY" : target?.id || "inIterations";
        action=control("Run settings",id);
        note=level==="error" ? "Correct the setting before running." : "Large runs can be cancelled without replacing the last complete run.";
      }
      add(level,text,note,action);
    }
  }

  for(const v of vars){
    if(v.unit==="OTHER" && !String(v.notes||"").trim()){
      add("warn",v.name+" has no documented unit.","Specify the measurement and scale in the variable notes.",variable(v,"notes"));
    }
    if(varUsesBasis(v.unit) && v.basis==="TY"){
      add("warn",v.name+" is in then-year dollars.","Formulas use this value as entered. Check for double escalation on lines with TY conversion.",variable(v,"basis"));
    }
  }
  const uncertain=new Set(vars.filter(v=>v.dist!=="DET").map(v=>v.name));
  for(const line of lines){
    if(!line.fyDriver && line.phasing?.type!=="CUSTOM_FY"){
      const start=parseDateUTC(line.start), end=parseDateUTC(line.end);
      if(start && end && (fiscalYearOfUTC(start)<1950 || fiscalYearOfUTC(end)>2100)){
        add("warn",line.name+" falls outside FY1950–FY2100.","Verify the calendar dates and index coverage beyond the base-year input range.",locate(line,"start"));
      }
    }
    const build=line.boe?.buildUp;
    if(build){
      const qty=vars.find(v=>v.id===build.quantityId), rate=vars.find(v=>v.id===build.rateId);
      if(qty?.unit!=="COUNT" || rate?.unit!=="RATE" || rate?.basis!=="BY" || build.equation!==line.baseExpr){
        add("warn",line.name+" differs from its documented quantity and rate.","Inspect the equation. Confirm count units and a base-year rate per unit.",locate(line,"baseExpr"));
      }
    }
    if(!countsOnly && layers.varUnc && layers.costUnc && line.dist!=="DET" && traceTokens(line,lines).some(key=>uncertain.has(key))){
      add("info",line.name+" samples both variables and line cost.","Check that the line spread excludes variation already captured by its inputs.",locate(line,"dist"));
    }
  }
  if(layers.riskReg){
    const events=settings.riskEvents || [];
    if(!events.length) add("warn","Risk register is on with no events.","No discrete impacts will be simulated. Add an event or disable the layer.",risk);
    events.forEach((event,index)=>{
      const shared=(event.allocations || []).some(a=>a.percent>0 && lines.some(l=>l.wbs===a.wbs &&
        ((layers.costUnc && l.dist!=="DET") || (layers.scheduleUnc && l.scheduleEffect))));
      if(shared && !String(event.overlap||"").trim()){
        add("warn",event.name+" may double count uncertainty in the same WBS element.",
          "Check the impact against cost ranges and schedule effects. Document any overlap.",{...risk,event:index});
      }
    });
  }
  if(layers.corr && !layers.costUnc) add("info","Line correlation has no effect while cost uncertainty is off.",
    "Shared variables and discrete events still use their own sampling rules.",corr);
  if(layers.corr && layers.costUnc && settings.sampling==="LHS"){
    add("info","Latin hypercube stratifies the initial line draws.","Correlation is applied in normal space. Transformed draws may share strata.",corr);
  }
  if(diag.lastRunOk===false && diag.lastError?.where==="run" && lines.length){
    const message=diag.lastError.msg;
    const line=lines[Number(message.match(/Line (\d+) \(/)?.[1])-1];
    add("warn","Previous attempt failed. "+message,"Review the inputs and rerun. Earlier results are unchanged.",line ? locate(line,"baseExpr") : sampling);
  }
  if(result){
    const {conv,meta,wbs,rankMeta}=result;
    if(!meta.inputs) add("warn","This historical run has no input snapshot.","Rerun to capture assumptions and enable reconciliation.",sampling);
    else if(countsOnly ? document.getElementById("runStamp")?.textContent.includes("Edited since run") : modelSignature(meta.inputs)!==modelSignature(model)){
      add("warn","Inputs changed since the last run.","Run the edited estimate before briefing. The mean checks still describe the prior inputs.",control("Run","btnRun"));
    }
    if(!conv) add("info","Convergence history is unavailable.","Rerun to inspect P50 and P80 stability.",sampling);
    else{
      const reference=Number.isFinite(conv.deltaTo10kP80Pct);
      const stable=reference ? conv.convergedTo10k : conv.converged;
      const spread=reference ? conv.deltaTo10kP80Pct : conv.deltaP80Pct;
      const label=reference ? "P80 difference from 10,000-trial reference" : "P80 range across the last three checkpoints";
      const detail=Number.isFinite(spread) ? label+" · "+(spread*100).toFixed(2)+"%." : "Too few checkpoints to assess convergence.";
      add(stable ? "info" : "warn",detail,stable
        ? "P50 and P80 pass the stability thresholds. Repeat with other seeds to check sampling variation."
        : "Increase trials or repeat with other seeds. Checkpoint stability cannot establish accuracy.",sampling);
    }
    if(wbs?.approx || (wbs && !wbs.quantiles)){
      add("warn",wbsQuantileLabel(wbs),"Use program trial totals to assess funding. Never sum subgroup percentiles.",sampling);
    }
    if(result.lines?.some(l=>l._approx)){
      add("warn","Individual line percentiles use a stride sample.","Use up to 50,000 trials for full line distributions. Program percentiles use all trials.",sampling);
    }
    if(rankMeta?.nSamples) add("info","Driver ranks use "+rankMeta.nSamples.toLocaleString("en-US")+" paired trials.",
      "Spearman rank correlation measures association with total cost. Shared inputs can move several lines together.",{label:"Charts",tab:"charts"});
  }
  return findings;
}

function openCheckTarget(target){
  if(target.tab) return deskTab(target.tab);
  if(target.line) deskLine(target.line.id);
  else deskOpen(target.id);
  requestAnimationFrame(()=>{
    let el;
    if(target.line || target.variable){
      const rows=document.querySelectorAll(target.line ? "#linesTbody tr" : "#varsTbody tr");
      const row=Array.from(rows).find(tr=>tr.dataset.id===(target.line || target.variable).id);
      const field=target.field || "name";
      el=row?.querySelector(field==="baseExpr" ? '[data-act="fxedit"]' : field==="phase" ? '[data-act="phaseEdit"]' : '[data-k="'+field+'"]');
    }else if(target.appn){
      el=Array.from(document.querySelectorAll("#inflationTablesWrap input")).find(i=>i.dataset.appn===target.appn && i.dataset.fy===target.fy);
    }else if(target.event!=null){
      el=document.querySelector('#riskEvents [data-risk-index="'+target.event+'"] [data-risk-field="overlap"]');
    }
    if(el && target.line && !el.getClientRects().length) deskReveal(el);
    if(el?.getClientRects().length){ el.focus(); el.scrollIntoView({block:"center",inline:"nearest"}); }
  });
}

function renderChecks(){
  const pane=document.getElementById("desk-checks");
  if(!pane) return;
  const result=getLastResultsForExport();
  deskValidation=validateInputs();
  const findings=checkFindings(state,result,deskValidation);
  const create=(parent,tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text!=null) el.textContent=text;
    if(cls) el.className=cls;
    parent.append(el);
    return el;
  };
  const button=(parent,label,action)=>{
    const b=create(parent,"button",label,"btn sm");
    b.type="button";
    b.addEventListener("click",action);
    return b;
  };
  const fragment=document.createDocumentFragment();
  const grid=create(fragment,"div",null,"checks-layout");
  const main=create(grid,"div");
  const side=create(grid,"aside");
  side.setAttribute("aria-label","Run evidence");
  const sheet=create(main,"section",null,"check-sheet");
  const balance=create(main,"section",null,"check-sheet");
  const balanceHead=create(balance,"div",null,"checks-head");
  create(balanceHead,"h2","Reconciliation");
  button(balanceHead,"FY Profile",()=>deskTab("fiscal"));
  const reconcile=(mode,title)=>{
    try{
      const profile=fiscalProfile(mode,state);
      const checks=profile.checks.slice();
      if(mode==="point" && result?.meta.inputs && modelSignature(result.meta.inputs)===modelSignature(state)){
        const d=Math.abs(profile.total-result.summary.pe);
        checks.push({name:"Run point estimate",ok:d<=Math.max(1e-7,Math.abs(profile.total)*1e-10),difference:d});
      }
      const group=create(balance,"div",null,"check-reconciliation");
      const heading=create(group,"h3",title+" · "+profile.basis+" USD · "+decisionMoney(profile.total));
      heading.title="Base "+profile.base;
      for(const check of checks){
        const row=create(group,"div",null,"check-row");
        create(row,"span",check.name);
        const delta=Number.isFinite(check.difference) ? check.difference.toExponential(2) : "unavailable";
        create(row,"span",check.ok ? "Balanced" : "Review Δ "+delta,check.ok ? "check-pass" : "check-fail").title="Maximum absolute residual in USD · "+delta;
        if(!check.ok) findings.warn.push({title:title+" · "+check.name+" is out of balance.",note:"Review the FY detail before using these results.",target:{label:"FY Profile",tab:"fiscal"}});
      }
    }catch(error){
      create(balance,"p",title+" unavailable. "+error.message,"check-note");
    }
  };
  if(!findings.error.length) reconcile("point","Current point estimate");
  else create(balance,"p","Resolve the blocking errors to check the current point estimate.","check-note");
  if(result?.meta.inputs) reconcile("mean","Last run mean");
  else create(balance,"p","Run the estimate to compare fiscal, WBS and appropriation means.","check-note");
  create(balance,"p","Checks use unrounded dollars. A residual up to the greater of $0.0000001 and 10⁻¹⁰ of total cost passes.","check-note");

  writeDeskHealth(findings);
  const head=create(sheet,"div",null,"checks-head");
  create(head,"h2","Estimate checks");
  create(head,"strong",findings.error.length ? "Run blocked" : "Run allowed",findings.error.length ? "check-fail" : "check-pass");
  for(const [key,label] of [["error","Blocking errors"],["warn","Warnings"],["info","Information"]]){
    const list=findings[key];
    const block=create(sheet,"section",null,"check-group");
    block.dataset.level=key;
    create(block,"h3",label+" · "+list.length);
    if(!list.length) continue;
    const ul=create(block,"ul");
    for(const item of list){
      const li=create(ul,"li");
      const content=create(li,"div");
      create(content,"span",item.title);
      create(content,"small",item.note);
      button(li,item.target.label,()=>openCheckTarget(item.target));
    }
  }
  const receipt=create(side,"section",null,"check-sheet");
  create(receipt,"h2","Last successful run");
  reviewLauncher(receipt,result);
  if(result){
    const meta=result.meta;
    const details=create(receipt,"dl");
    for(const [key,value] of [
      ["Run ID",meta.runId],["Completed",meta.ranAt],["Model",meta.modelFingerprint],
      ["Input schema",meta.modelSchema],["Engine",meta.engineVersion],["Method",meta.methodVersion],
      ["Dollars",[meta.outputBasis,meta.units,meta.baseYearFY && "· Base FY"+meta.baseYearFY].filter(Boolean).join(" ")],
      ["Sampling",[meta.sampling,meta.iterations?.toLocaleString("en-US"),"trials"].join(" ")],["Seed",meta.seed],
      ["Execution",[meta.execution,Number.isFinite(meta.ms) ? meta.ms+" ms" : ""].filter(Boolean).join(" · ")],
      ["Quantiles",meta.quantileConvention]
    ]){ create(details,"dt",key); create(details,"dd",value==null || value==="" ? "Unrecorded" : value); }
  }else create(receipt,"p","No completed run in this estimate.","check-note");
  const test=create(side,"section",null,"check-sheet");
  create(test,"h2","Engine self-test");
  const status=create(test,"p",null,"check-note");
  status.setAttribute("role","status");
  const showStatus=()=>{
    const last=diag.lastSelfTest;
    status.textContent=diagnosticInProgress ? "Running checks …" : last ? (last.pass ? "Passed" : "Failed · see details")+" · "+last.ranAt : "Not run this session.";
  };
  showStatus();
  const runCheck=button(test,"Run engine self-test",async()=>{
    runCheck.disabled=true;
    try{
      const pending=runSelfTestUI();
      showStatus();
      await pending;
    }finally{
      showStatus();
      runCheck.disabled=false;
    }
  });
  runCheck.id="check-engine";
  create(test,"p","Uses an isolated fictional model. Your working inputs and results stay in place.","check-note");
  pane.replaceChildren(fragment);
}
