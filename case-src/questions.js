// Local read contract. A scripted adapter chooses IDs only. All words, quantities,
// qualifications and evidence links come from the application, never from notes.
const caseQuestions=(()=>{
  const version="local-1", purpose="synthetic-review";
  const ops={describeRun:[],getChecks:[],traceLine:["lineId","fy"],evaluateCoverage:["budget","target"],
    compareRuns:["otherId"],explainPivot:["revisionId"]};
  const denied=()=>{throw Error("This read is outside the selected review scope.")};
  const requireScope=value=>{if(!value)denied()};
  const money=v=>decisionMoney(v), count=v=>v.toLocaleString("en-US");
  function adapter(menu){return {version,revision:menu.revision,ids:menu.ids}}
  function accept(reply,menu){
    requireScope(reply?.version===version && reply.revision===menu.revision && Array.isArray(reply.ids) &&
      Object.keys(reply).length===3 && reply.ids.length===menu.ids.length && menu.ids.length>0 &&
      menu.ids.every((id,i)=>id===reply.ids[i]));
    return true;
  }
  function session(grant){
    const {recordId,project,otherId=null}=grant;
    requireScope(grant.enabled===true && grant.purpose===purpose && grant.role==="local-reviewer" &&
      /^[a-f0-9]{64}$/.test(recordId) && /^[a-f0-9]{64}$/.test(project));
    let stopped=false,n=0,active=null;
    const audit=[];
    function check(signal){
      if(signal.aborted||stopped)throw Error("Read cancelled. The review is unchanged.");
    }
    function cancel(){active?.abort()}
    function stop(){stopped=true;cancel()}
    async function ask(op,args={}){
      if(stopped || active)denied();
      if(n>=24)throw Error("Session limit reached. Start a new review session.");
      requireScope(Object.hasOwn(ops,op) && args && typeof args==="object" &&
        Object.keys(args).length===ops[op].length && ops[op].every(k=>Object.hasOwn(args,k)));
      const input={...args};
      const controller=active=new AbortController(),signal=controller.signal;
      const start=performance.now(),timer=setTimeout(()=>controller.abort(),4000);
      const entry={operation:op,sequence:++n,status:"declined",version};
      audit.push(entry);
      try{
        const result=await Promise.race([read(op,input,signal),new Promise((_,reject)=>signal.addEventListener("abort",
          ()=>reject(Error("Read cancelled or timed out. Open the checks for direct review.")),{once:true}))]);
        check(signal);
        if(performance.now()-start>4000)throw Error("Read timed out. Open the checks for direct review.");
        entry.status="answered";
        return freezeRunInputs(result);
      }finally{clearTimeout(timer);active=null}
    }
    async function read(op,input,signal){
      await new Promise(resolve=>setTimeout(resolve,0));
      check(signal);
      const rec=await caseReview.get(recordId);
      requireScope(rec && rec.modelHash===project);
      const {run,decision}=rec,m=run.meta,units=m.outputBasis+" USD";
      const index=r=>new Map(caseVerify.check(r.run,r.decision).map(row=>[row.path,row]));
      const rows=index(rec);
      const claims=[],caveats=[],unanswered=[],proposed=[];
      function add(text,refs,source=rec,map=rows){
        const refsOK=refs.every(k=>map.has(k));
        requireScope(refsOK && refs.length>0 && refs.length<=8 && claims.length<12);
        claims.push({id:op+"-"+(claims.length+1),text,evidence:refs.map(path=>({revision:source.id,path,status:map.get(path).status}))});
      }
      function verified(path,map=rows){
        const row=map.get(path);
        if(row?.status!=="pass" || row.observed==null)throw Error("This calculation has no passing check. Inspect the source evidence.");
        return row.observed;
      }
      if(op==="describeRun"){
        const basis=verified("meta.outputBasis"),fy=verified("meta.baseYearFY"),sampling=verified("meta.sampling");
        requireScope(["LHS","MC"].includes(sampling));
        add(count(verified("meta.iterations"))+" "+sampling+" trials used seed "+verified("meta.seed")+" in "+basis+" USD with base FY"+fy+".",
          ["meta.iterations","meta.seed","meta.sampling","meta.outputBasis","meta.baseYearFY"]);
        for(const [label,field] of [["Point estimate","pe"],["Mean","mean"],["P80","p80"]]){
          const path="summary."+field;
          if(rows.get(path)?.status==="pass")add(label+" was "+money(verified(path))+".",[path]);
          else unanswered.push(label+" requires further review.");
        }
        const layers=[["costUnc","line uncertainty"],["varUnc","variable uncertainty"],["corr","correlation"],["scheduleUnc","schedule"],["riskReg","risk register"]];
        const on=layers.filter(([k])=>m.layers[k]);
        add(on.length?"Enabled layers include "+on.map(x=>x[1]).join(", ")+".":"All optional layers were off.",layers.map(([k])=>"layers."+k));
        caveats.push(count(run.warnings.length)+" run warnings. Check Run evidence for details.");
      }else if(op==="getChecks"){
        const applicable=[...rows.values()].filter(x=>x.status!=="not applicable");
        const passed=applicable.filter(x=>x.status==="pass").length;
        if(!applicable.length || rows.has("inventory"))throw Error("Incomplete inventory. Inspect checks directly.");
        const issues=applicable.filter(x=>x.status!=="pass").sort((a,b)=>Number(b.status==="fail")-Number(a.status==="fail"));
        add(count(passed)+" of "+count(applicable.length)+" applicable checks passed. "+count(issues.filter(r=>r.status==="fail").length)+" failed.",
          (issues.length?issues:applicable).slice(0,3).map(x=>x.path));
        for(const kind of ["missing evidence","unsupported"]){
          const found=issues.filter(r=>r.status===kind);
          if(found.length)add(count(found.length)+" checks have status “"+kind+"”.",found.slice(0,3).map(r=>r.path));
        }
        unanswered.push("Source quality and the choice of distributions require expert review.");
      }else if(op==="traceLine"){
        const {lineId,fy}=input;
        requireScope(typeof lineId==="string" && run.fy.keys.includes(fy));
        const line=m.inputs.lines.find(l=>l.id===lineId);requireScope(line);
        const prefix="lines."+caseVerify.key(lineId)+".",base=prefix+"pointBY",annual=prefix+fy+".";
        const row=rows.get(base);
        requireScope(row);
        if(row.status==="pass"){
          const refs=row.sources.filter(s=>s.startsWith("meta.inputs.vars.")||s.startsWith("lines."));
          add("Base amount "+money(verified(base))+" BY. The source view shows the expression and input values.",[base]);
          if(refs.length>8)caveats.push("Open the frozen line to inspect the full list of dependencies.");
        }else{add("The base calculation is "+row.status+".",[base]);unanswered.push("Resolve the input or index gap before using this amount.")}
        if(rows.has(prefix+"source"))add("The line has no recorded basis-of-estimate source.",[prefix+"source"]);
        const point=annual+"point", weight=annual+"weight", factor=annual+"factor";
        if(rows.get(point)?.status==="pass" && rows.get(weight)?.status==="pass" && rows.get(factor)?.status==="pass"){
          add(fy+" received "+(100*verified(weight)).toFixed(3)+"% of the base amount. The index ratio was "+Number(verified(factor).toPrecision(8))+
            ", giving "+money(verified(point))+" "+units+".",[point,weight,factor]);
        }else if(rows.has(point))add(fy+" treatment is "+rows.get(point).status+".",[point]);
        else unanswered.push("No checked annual calculation is available for this line.");
        caveats.push("This traces the deterministic amount. Sampled means can also reflect risk, schedule and shared inputs.");
      }else if(op==="evaluateCoverage"){
        const {budget,target}=input;
        requireScope(typeof budget==="number" && typeof target==="number" && Math.round(target*100)/100===target);
        const result=caseVerify.coverage(run.totals,budget,target,decision.increment);
        const exact=run.totals.filter(x=>x<=budget).length, required=Math.ceil(Math.round(target*100)*m.iterations/100);
        if(exact!==result.count || required!==result.required || result.minimum==null ||
          run.totals.filter(x=>x<=result.minimum).length<required ||
          (result.previous!==null && run.totals.filter(x=>x<=result.previous).length>=required))throw Error("No verified threshold in range.");
        const saved=budget===decision.budget&&target===decision.target;
        const refs=saved?["decision.coverage","decision.required","decision.met"]:["totals.length"];
        refs.forEach(k=>verified(k));
        add(count(exact)+" of "+count(m.iterations)+" trials were at or below "+money(budget)+" "+units+". That "+(result.met?"meets":"misses")+" the "+Math.round(target*100)+"% target.",refs);
        add("The smallest qualifying budget was "+money(result.minimum)+" at increments of "+money(decision.increment)+".",saved?["decision.minimum","decision.at"]:["totals.length"]);
        if(result.previous!==null)add(money(result.previous)+" covered "+count(result.below)+" trials, below the "+count(required)+" required.",saved?["decision.previous","decision.below"]:["totals.length"]);
        if(!saved)caveats.push("What-if calculation on the frozen trials. Save a new funding decision before briefing these figures.");
        if(!result.met)proposed.push("Test the minimum budget against the applicable annual limits.");
      }else if(op==="compareRuns"){
        requireScope(otherId && input.otherId===otherId && otherId!==recordId);
        const other=await caseReview.get(otherId);
        requireScope(other && other.run.meta.runId!==m.runId);
        const paired=runComparisonData(run,other.run,decision.budget);
        if(!paired.comparable)throw Error("Dollar basis or methods differ. Use comparable reviews.");
        const second=index(other), p=verified("summary.p80"), q=verified("summary.p80",second);
        add("Selected P80 was "+money(p)+" "+units+".",["summary.p80"]);
        add("Comparison P80 was "+money(q)+". Change from the selected run was "+money(q-p)+".",["summary.p80"],other,second);
        add(count(paired.changes.length)+" input or setting differences were recorded. Inspect Compare Runs for details.",["meta.iterations","meta.seed"]);
        caveats.push(...paired.warnings,"An association or difference cannot establish causation.");
        proposed.push("Hold seed and settings fixed and rerun one changed assumption at a time.");
      }else if(op==="explainPivot"){
        requireScope(typeof input.revisionId==="string");
        const sweep=await caseAlternatives.pivot(input.revisionId,recordId);
        requireScope(sweep?.recordId===recordId);
        const {budget,target}=sweep.terms;
        for(const seed of sweep.seeds.slice(0,4)){
          const series=sweep.rows.filter(r=>r.seed===seed).sort((a,b)=>a.value-b.value);
          const shifts=series.slice(1).flatMap((b,i)=>{
            const a=series[i];
            return (b.count>=b.required)===(a.count>=a.required)?[]:[a.value+" to "+b.value+" ("+a.count+" to "+b.count+" covered)"];
          });
          add("Seed "+seed+" at "+money(budget)+" and "+Number((100*target).toFixed(6))+"% coverage. "+
            (shifts.length?shifts.length+" crossing(s), first interval "+shifts[0]+".":"No crossing in the tested range."),["meta.iterations"]);
          claims.at(-1).sweepRevision=input.revisionId;
        }
        caveats.push("Recorded sweep counts only. Open the saved alternative for the tested units, annual limits and resolution. Raw trial evidence for these reruns is unavailable.");
      }
      check(signal);
      requireScope(await caseReview.get(recordId)===rec);
      const menu={version,revision:recordId,ids:claims.map(c=>c.id)};
      const response=adapter(menu);
      accept(response,menu);
      const answer={version,revision:recordId,claims,caveats,unanswered,proposed};
      requireScope(JSON.stringify(answer).length<=10000);
      return answer;
    }
    return Object.freeze({ask,cancel,stop,audit:()=>audit.map(r=>({...r}))});
  }
  return Object.freeze({version,session,accept});
})();

function reviewQuestions(host,record,jump){
  // No assistant state survives a context change or a closed dialog.
  const make=(p,tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;p.append(e);return e};
  const action=(p,t,fn,id)=>{const e=make(p,"button",t);e.type="button";e.id=id;e.onclick=fn;return e};
  const field=(p,t,tag,id)=>{const l=make(p,"label");make(l,"span",t);const e=make(l,tag);e.id=id;return e};
  const show=(p,t,cls)=>{const e=make(p,"p",t);if(cls)e.className=cls;return e};
  const wrapper=make(host,"div");wrapper.className="rv-layout rv-questions";
  const left=make(wrapper,"section"),right=make(wrapper,"section");left.className="rv-form";right.className="rv-detail";
  right.setAttribute("aria-live","polite");
  make(left,"h3","Questions about this run");
  show(left,"Offline · Scripted answers use checked fields. No provider, chat history or background access.");
  const op=field(left,"Question","select","rqOp");
  for(const [key,t] of [["describeRun","What does this run show?"],["evaluateCoverage","Would this budget meet the target?"],["traceLine","How was a line phased?"],["getChecks","What still needs review?"],["compareRuns","How did P80 change?"],["explainPivot","Where did coverage change?"]])op.add(new Option(t,key));
  const extra=make(left,"div");extra.className="rv-form";
  const controls=make(left,"div");controls.className="rv-bar";
  show(left,"Use fictional examples only. Selecting another record or question resets read access.");
  const m=record.run.meta;
  let active=null,revision=0;
  const run=action(controls,"Use this fictional run",async()=>{
    const key=revision,method=op.value;
    const input={};
    const read=id=>extra.querySelector("#"+id)?.value;
    if(method==="evaluateCoverage"){input.budget=parseMoneyInput(read("rqBudget"));input.target=Number(read("rqTarget"))/100}
    if(method==="traceLine"){input.lineId=read("rqLine");input.fy=read("rqFY")}
    if(method==="compareRuns")input.otherId=read("rqCompare");
    if(method==="explainPivot")input.revisionId=read("rqPivot");
    run.disabled=true;stop.disabled=false;
    right.replaceChildren();show(right,"Reading frozen evidence…");
    try{
      active??=caseQuestions.session({enabled:true,role:"local-reviewer",purpose:"synthetic-review",recordId:record.id,project:record.modelHash,otherId:input.otherId});
      const a=await active.ask(method,input);
      if(key!==revision || !wrapper.isConnected)return;
      right.replaceChildren();
      make(right,"h3","Evidence · "+record.id.slice(0,8));
      for(const claim of a.claims){
        const row=make(right,"div");row.className="rq-claim";show(row,claim.text);
        const links=make(row,"div");links.className="rv-bar";
        for(const ref of claim.evidence){
          const label=ref.path.startsWith("lines.")?ref.path.split(".").slice(2).join(" · "):ref.path;
          const b=make(links,"button",label+" · "+ref.status);b.type="button";
          b.onclick=()=>jump(ref.path,ref.revision);
        }
        if(claim.sweepRevision)make(links,"small","Compare Runs · revision "+claim.sweepRevision.slice(0,10));
      }
      for(const caveat of a.caveats)show(right,caveat,"rv-warning");
      for(const gap of a.unanswered)show(right,gap,"rv-warning");
      for(const suggestion of a.proposed)show(right,"Suggested next step — "+suggestion);
      run.textContent="Check again";
    }catch(e){if(key===revision){right.replaceChildren();show(right,e.message,"rv-warning")}}
    finally{if(key===revision)run.disabled=false}
  },"rqRead");
  const stop=action(controls,"End session",()=>reset(),"rqStop");
  function reset(){
    revision++;active?.stop();active=null;stop.disabled=true;run.disabled=false;
    run.textContent="Use this fictional run";right.replaceChildren();
    make(right,"h3","Read access is off");
    show(right,"Select a question and confirm the fictional review. Results stay linked to decision "+record.id.slice(0,8)+".");
  }
  async function fields(){
    reset();extra.replaceChildren();const key=revision;
    if(op.value==="evaluateCoverage"){
      field(extra,"Budget · "+m.outputBasis+" USD","input","rqBudget").value=record.decision.budget;
      field(extra,"Target (%)","input","rqTarget").value=Math.round(record.decision.target*100);
    }
    if(op.value==="traceLine"){
      const line=field(extra,"Frozen line","select","rqLine"),fy=field(extra,"Fiscal year","select","rqFY");
      for(const l of m.inputs.lines)line.add(new Option((l.wbs||"Unassigned")+" · "+l.name,l.id));
      for(const y of record.run.fy.keys)fy.add(new Option(y,y));
    }
    if(op.value==="compareRuns"||op.value==="explainPivot"){
      run.disabled=true;
      const pair=op.value==="compareRuns";
      const list=pair?(await caseReview.list()).filter(r=>r.run.meta.runId!==m.runId).map(r=>[r.id,r.run.meta.runId.slice(0,8)+" · "+r.run.meta.ranAt+" · "+r.id.slice(0,8)]):
        (await caseAlternatives.pivots(record.id)).map(id=>[id,"Revision "+id.slice(0,12)]);
      if(key!==revision)return;
      if(!list.length){show(extra,pair?"Complete another run first.":"Save a tested pivot for this exact review under Compare Runs.");return}
      const select=field(extra,pair?"Additional fictional review":"Saved pivot","select",pair?"rqCompare":"rqPivot");
      for(const [id,label] of list)select.add(new Option(label,id));
      select.onchange=reset;run.disabled=false;
      if(pair)run.textContent="Use both fictional runs";
    }
  }
  op.onchange=fields;fields();
  return ()=>{revision++;active?.stop();active=null};
}
