// Fiscal allocation uses the same inputs, weights and conversion functions as
// simulationSteps. No draws, rounded money, or marginal percentiles enter this table.
function fiscalProfile(mode = "point", source = state){
  const mean = mode === "mean";
  const model = mean ? source.lastMeta?.inputs : source;
  if(!model || (mean && !source.lastLines?.length)) throw Error("Run the estimate to capture line and fiscal-year means.");
  const {settings,lines} = model;
  if(!lines.length) throw Error("Add a cost line in WBS & Inputs to begin phasing.");
  const basis = settings.outputBasis, base = "FY"+settings.baseYearFY;
  const raw = buildVarValueMap(model);
  const appnOf = line=>normalizeAppn(line.appn) || "3400";
  const convert = buildVarConversionFactorMap(model,[...new Set(lines.map(appnOf))]);
  const inputs = new Map(model.vars.map(v=>[v.name.toUpperCase(),v]));
  const det = computeLineBaseDeterministicAll(lines,raw,convert);
  const layers = normalizeLayers(settings.layers);
  const risks = buildRiskPlan(model,layers);
  const report = lines.concat(risks.rows);
  const phase = lines.map(buildLinePhasingCalc).concat(risks.rows.map(row=>row.phasingCalc));
  const dates = report.map((line,i)=>fiscalFormulaYears(line,raw) || phase[i].fyKeys);
  const sched = mean && layers.scheduleUnc ? compileScheduleCase(settings,lines,dates) : null;
  const years = mean ? source.lastFy.keys.slice() : [...new Set(dates.flat())].sort();
  const factors = basis === "TY" ? buildInflationFactorCache(model,years) : null;
  const expected = new Map();
  for(const event of risks.events){
    for(const a of event.allocs) expected.set(a.lineIndex,event.probability * (event.low/2+event.high/2) * a.fraction);
  }
  const issues = new Set();
  const timingNotes = [];
  const rows = report.map((line,i)=>{
    const fail = msg=>{throw Object.assign(Error((line.name || "Line "+(i+1))+" · "+msg),{lineId:line.id});};
    if(i<lines.length && normalizeBaseMode(line.baseMode)!=="FORMULA" && (line.baseCost==null || String(line.baseCost).trim()===""))
      fail("Missing base cost. Enter a nonnegative amount, including 0 for a zero-cost line.");
    if(det.status[i] && !det.status[i].ok) fail(det.status[i].msg);
    if(!dates[i].length) fail("Missing or invalid schedule. Check start and end dates or FY weights.");
    const custom=!line.fyDriver && line.phasing?.type==="CUSTOM_FY" ? line.phasing.fy || {} : null;
    let timingNote="";
    if(custom){
      const weights = Object.values(custom);
      if(weights.some(n=>!Number.isFinite(n) || n<0)) fail("Enter finite, nonnegative custom FY weights.");
      const sum = fiscalSum(weights);
      if(!sum) timingNote="Missing positive custom weights. CASE uses the line dates.";
      else if(Math.abs(sum-100)>1e-6) timingNote="Custom weights total "+sum+"%. CASE normalizes to 100%.";
      if(timingNote) timingNotes.push({id:line.id,text:line.name+" · "+timingNote});
    }
    const appn = appnOf(line);
    const escalate = factors && normalizeInflRule(line.inflRule)!=="OFF";
    const gaps = new Set();
    const indexMissing = fy=>{
      const value=model.inflationTables?.[appn]?.levels?.[fy];
      if(Number.isFinite(value) && value>0) return false;
      if(Number.isFinite(value)) fail("Invalid "+appn+" index for "+fy+". Enter a positive level.");
      const message=appn+" · "+fy+" missing index (used "+getIndexLevelForFY(model,appn,fy)+")";
      issues.add(message);
      gaps.add(message);
      return true;
    };
    for(const token of traceTokens(line,lines)){
      const key = convert[token] ? token : token.replace(/_FY\d{4}$/,"");
      if(convert[key] && inputs.has(key)){
        indexMissing("FY"+inputs.get(key).byFY);
        indexMissing(base);
      }
    }
    const fallback = !!(gaps.size || (escalate && indexMissing(base)));
    const active = new Set(dates[i]);
    if(sched?.affected[i] && sched.probability>0){
      for(const year of dates[i]) active.add("FY"+(fyNumFromKey(year)+sched.slipYears));
      for(const year of sched.extension[i]) active.add(year);
    }
    const flags = years.map(fy=>active.has(fy) && ((escalate && indexMissing(fy)) || fallback));
    const weight = years.map((fy,k)=>(phase[i].fyWeights.get(fy) || 0) * (escalate ? factors.get(appn)[k] : 1));
    const run = mean ? source.lastLines[i] : null;
    if(mean && (!run || run.id!==line.id)) fail("Run inputs and saved lines differ. Rerun to rebuild the table.");
    // Fixed phasing is linear. Undo the weighted TY factor once and phase
    // the mean BY cost. Direct formulas and moving schedules store trial FY sums.
    const annual = det.annual[i];
    let cost = expected.get(i) ?? det.bases[i];
    if(mean && !run.fyMean){
      if(annual || sched?.affected[i]) fail("Recorded FY means are missing. Rerun to rebuild the table.");
      cost = run.mean / (escalate ? fiscalSum(weight) : 1);
    }
    const amounts = years.map((fy,k)=>{
      if(!active.has(fy)) return custom?.[fy]===0 ? 0 : null;
      const n = run?.fyMean ? run.fyMean[k]
        : annual ? annual[fy] * (escalate ? factors.get(appn)[k] : 1)
        : cost * weight[k];
      if(!Number.isFinite(n) || n<0) fail("Check the "+fy+" amount. Costs must be finite and nonnegative.");
      return n;
    });
    const risk = i>=lines.length;
    const timing = risk ? "Fixed allocation · "+dates[i][0] : annual ? "FY driver · "+line.fyDriver :
      custom ? "Custom FY allocation"+(timingNote ? " · "+timingNote : "") : phaseLabel(line.phase)+" · "+line.start+" – "+line.end;
    return {id:line.id,name:line.name,wbs:wbsPrefixes(line.wbs).at(-1),appn,risk,timing,
      amounts,total:fiscalSum(amounts),flags,gaps:[...gaps],expected:mean ? run.mean : cost};
  });
  const totals = years.map((_,k)=>fiscalSum(rows.map(r=>r.amounts[k])));
  const total = fiscalSum(totals);
  if(!Number.isFinite(total)) throw Error("The phased total exceeds the supported numeric range.");
  const program = mean ? source.lastSummary.mean : basis==="BY" ? fiscalSum(rows.map(r=>r.expected)) : fiscalSum(rows.map(r=>r.total));
  const checks = [];
  function check(name,deltas){
    const difference=deltas.reduce((a,b)=>Math.max(a,Math.abs(b)),0);
    checks.push({name,ok:difference<=Math.max(1e-7,Math.abs(program)*1e-10),difference});
  }
  const groups = {wbs:fiscalGroups(rows,years,"wbs"),appn:fiscalGroups(rows,years,"appn")};
  check("FY sum to program",[total-program,...(mean ? totals.map((n,k)=>n-source.lastFy.mean[k]) : [])]);
  for(const [key,title] of [["wbs","WBS"],["appn","Appropriation"]]){
    const roots=groups[key].filter(g=>!g.depth);
    const differences=[fiscalSum(roots.map(g=>g.total))-program];
    if(mean){
      const nodes=new Map(source.lastWbs.model.nodes.map((n,i)=>[n.key,i]));
      for(const group of groups[key]){
        const reference=key==="wbs" ? source.lastWbs.stats[nodes.get(group.key)]?.mean
          : fiscalSum(group.members.map(r=>r.expected));
        differences.push(group.total-reference);
      }
    }
    check(title+" roll-up",differences);
  }
  if(mean) check("Line means",rows.map(r=>r.total-r.expected));
  return {model,mode,meta:mean ? source.lastMeta : null,years,rows,totals,total,checks,issues:[...issues],timingNotes,groups,basis,base};
}

function fiscalSum(values){
  return values.reduce((sum,n)=>sum+(n ?? 0),0);
}

function fiscalGroups(rows,years,by){
  const groups=new Map();
  for(const row of rows){
    const keys=by==="wbs" ? wbsPrefixes(row.wbs) : [row.appn];
    keys.forEach((key,depth)=>{
      if(!groups.has(key)) groups.set(key,{key,depth,parents:keys.slice(0,depth),members:[],direct:[]});
      const group=groups.get(key);
      group.members.push(row);
      if(depth===keys.length-1) group.direct.push(row);
    });
  }
  return [...groups.values()].sort((a,b)=>wbsCompare(a.key,b.key)).map(group=>{
    const amounts=years.map((_,k)=>{
      const active=group.members.map(r=>r.amounts[k]).filter(v=>v!==null);
      return active.length ? fiscalSum(active) : null;
    });
    return {...group,amounts,total:fiscalSum(amounts)};
  });
}

const fiscalView={mode:"point",group:"wbs",period:"annual",folded:{wbs:new Set(),appn:new Set()}};
const fiscalUSD=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
function fiscalMoney(n){
  if(n===null) return "—";
  if(n>0 && n<0.005) return "<$0.01";
  return fiscalUSD.format(n).replace(/\.00$/,"");
}

function fiscalSeries(values,cumulative){
  if(!cumulative) return values;
  let sum=null;
  return values.map(n=>n===null ? sum : (sum=(sum ?? 0)+n));
}

// Flat one-row-per-allocation exchange. No subtotals for Excel to double-count.
function fiscalExport(data,view,sep){
  const cells=[["Group","WBS","Appropriation","Line ID","Cost line","Timing","Type","Measure","Period",
    "Currency","Basis","Base FY","Source","Model fingerprint","Engine","Seed","Trials","Sampling","Index gaps",...data.years,"Total"]];
  const fingerprint=data.meta?.modelFingerprint || modelFingerprint(data.model);
  for(const group of data.groups[view.group]){
    for(const r of group.direct){
      cells.push([group.key,r.wbs,r.appn,r.id,r.name,r.timing,r.risk ? "Risk allocation" : "Line",
        data.mode==="mean" ? "Run mean" : "Point estimate",view.period,"USD",data.basis,data.base,
        data.meta?.runId || "Working estimate",fingerprint,data.meta?.engineVersion || DIAG_BUILD,
        data.meta?.seed,data.meta?.iterations,data.meta?.sampling,r.gaps.join(" | "),
        ...fiscalSeries(r.amounts,view.period==="cumulative"),r.total]);
    }
  }
  const encode=sep==="\t" ? tsvSafe : csvSafe;
  return cells.map(row=>row.map(encode).join(sep)).join("\r\n");
}

function renderFiscal(){
  const root=document.getElementById("desk-fiscal");
  if(!root) return;
  const view=fiscalView;
  const oldGrid=root.querySelector(".fy-scroll");
  const position=[oldGrid?.scrollLeft || 0,oldGrid?.scrollTop || 0];
  const oldFocus=root.contains(document.activeElement) ? document.activeElement.id : "";
  root.replaceChildren();
  function put(parent,tag,text,cls){
    const el=document.createElement(tag);
    if(text!==undefined) el.textContent=text;
    if(cls) el.className=cls;
    parent.append(el);
    return el;
  }
  function button(parent,label,action,cls="btn sm"){
    const b=put(parent,"button",label,cls);
    b.type="button"; b.addEventListener("click",action);
    return b;
  }
  const tools=put(root,"div",undefined,"fy-tools");
  function choice(key,label,options){
    const field=put(tools,"label",label);
    const select=put(field,"select");
    select.id="fy-"+key;
    for(const [value,name] of options) select.add(new Option(name,value));
    select.value=view[key];
    select.addEventListener("change",()=>{view[key]=select.value; renderFiscal();});
    return select;
  }
  const hasRun=!!(state.lastMeta?.inputs && state.lastLines?.length);
  if(!hasRun) view.mode="point";
  const select=choice("mode","Measure",[["point","Point estimate"],["mean","Last run mean"]]);
  select.options[1].disabled=!hasRun;
  choice("group","Group by",[["wbs","WBS"],["appn","Appropriation"]]);
  choice("period","View",[["annual","Annual"],["cumulative","Cumulative"]]);
  if(oldFocus) document.getElementById(oldFocus)?.focus({preventScroll:true});
  let data;
  try{data=fiscalProfile(view.mode);}
  catch(error){
    const warning=put(root,"div",error.message+" ","fy-warning");
    warning.setAttribute("role","alert");
    button(warning,error.lineId ? "Review line" : "Review inputs",()=>error.lineId
      ? deskLine(error.lineId) : document.querySelector("#tab-inputs")?.click());
    return;
  }
  const {years,rows,totals,total,issues,basis,base,checks,model}=data;
  const mean=data.mode==="mean", cumulative=view.period==="cumulative";
  const folded=view.folded[view.group];
  const groups=data.groups[view.group];
  const actions=put(tools,"div",undefined,"fy-actions");
  const status=put(actions,"span");
  status.setAttribute("role","status");
  button(actions,"Copy",async()=>{
    const tsv=fiscalExport(data,view,"\t");
    try{await navigator.clipboard.writeText(tsv);}
    catch{
      const previous=document.activeElement;
      const area=put(root,"textarea");
      area.value=tsv; area.select();
      const ok=document.execCommand("copy"); area.remove(); previous.focus();
      if(!ok){status.textContent="Copy blocked. Use CSV."; return;}
    }
    status.textContent="Copied "+rows.length+" rows";
  }).id="fy-copy";
  button(actions,"Save CSV",()=>downloadTextFile("\uFEFF"+fiscalExport(data,view,","),
    "CASE-"+basis+"-"+view.mode+"-"+view.period+"-"+(mean ? state.lastMeta.runId : "working")+".csv")).id="fy-csv";
  const heading=put(root,"div",undefined,"fy-heading");
  const title=put(heading,"h2",basis==="TY" ? "Then-year dollars (TY) · "+base+" base" : "Base-year dollars (BY) · "+base);
  title.id="fy-title";
  const run=state.lastMeta;
  const source=mean ? "Run "+String(run.runId || "legacy").slice(0,8)+" · "+run.iterations.toLocaleString("en-US")+" trials"
    +(modelSignature(state)!==modelSignature(model) ? " · Prior inputs" : "")
    : "Working estimate · Nominal schedule"+(rows.some(r=>r.risk) ? " + expected discrete risk" : "");
  put(heading,"span",source);
  if(issues.length){
    const box=put(root,"div",undefined,"fy-warning");
    put(box,"strong","† Missing index · Provisional "+basis+" values. ");
    put(box,"span",issues.join(" · ")+". CASE uses the prior level, then the next available level, then 1. ");
    if(!mean) button(box,"Review indices",()=>deskOpen("inflationCard"));
  }
  for(const note of data.timingNotes){
    const box=put(root,"div",note.text+" ","fy-warning");
    button(box,"Review line",()=>mean ? openEstimateInspector(note.id,true) : deskLine(note.id));
  }
  const failed=checks.filter(c=>!c.ok);
  if(failed.length) put(root,"div","Balance check failed · "+failed.map(c=>c.name).join(", ")+". Review Diagnostics before using this profile.","fy-warning");
  const summary=put(root,"div",undefined,"fy-first");
  const trend=fiscalSeries(totals,true);
  const max=Math.max(1,...totals);
  const headings=put(summary,"div");
  for(const s of ["US FY","Annual","To date"]) put(headings,"strong",s);
  years.forEach((year,k)=>{
    const line=put(summary,"div");
    put(line,"span",year);
    put(line,"span",fiscalMoney(totals[k]));
    put(line,"span",fiscalMoney(trend[k]));
    const bar=put(line,"i");
    bar.style.width=100*totals[k]/max+"%";
  });
  const controls=put(root,"div",undefined,"fy-controls");
  const allFolded=groups.filter(g=>!g.depth).every(g=>folded.has(g.key));
  button(controls,allFolded ? "Expand all" : "Collapse all",()=>{
    folded.clear();
    if(!allFolded) groups.forEach(g=>folded.add(g.key));
    renderFiscal();
  },"fy-link").id="fy-fold";
  put(controls,"span","$0 = zero · — = not applicable"+(issues.length ? " · † = missing index" : ""));
  const grid=put(root,"div",undefined,"fy-scroll");
  grid.tabIndex=0; grid.setAttribute("role","region"); grid.setAttribute("aria-labelledby","fy-title");
  const table=put(grid,"table");
  table.setAttribute("aria-label",source+" · "+view.period+" "+basis+" USD by "+(view.group==="wbs" ? "WBS" : "appropriation"));
  const head=table.createTHead().insertRow();
  for(const label of [view.group==="wbs" ? "WBS / cost line" : "Appropriation / cost line",...years,"Total"]){
    put(head,"th",label).scope="col";
  }
  const body=table.createTBody();
  const jump=row=>{
    if(mean) return openEstimateInspector(row.id,true);
    if(row.risk) return deskOpen("riskRegisterCard");
    deskLine(row.id);
  };
  function makeRow(label,row,cls,depth){
    const tr=body.insertRow();
    tr.className=cls;
    const th=put(tr,"th");
    th.scope="row";
    th.style.setProperty("--fy-depth",String(Math.min(depth,5)));
    const detail=cls==="fy-line";
    if(detail){
      const b=button(th,label,()=>jump(row),"fy-line-link");
      b.title=label+" · "+row.timing;
      tr.dataset.lineId=row.id;
    }else if(row.key){
      tr.dataset.group=row.key;
      const b=button(th,label,()=>{
        if(folded.has(row.key)) folded.delete(row.key); else folded.add(row.key);
        renderFiscal();
        document.getElementById(b.id)?.focus({preventScroll:true});
      },"fy-group-link");
      b.id="fy-toggle-"+tr.rowIndex;
      b.title=label;
      b.setAttribute("aria-expanded",String(!folded.has(row.key)));
    }else th.textContent=label;
    const series=[...fiscalSeries(row.amounts,cumulative),row.total];
    series.forEach((amount,k)=>{
      const td=tr.insertCell();
      const gap=detail && (k===years.length || cumulative ? row.flags.slice(0,k+1).some(Boolean) : row.flags[k]);
      const text=fiscalMoney(amount)+(gap ? " †" : "");
      if(amount===null){td.textContent="—";td.setAttribute("aria-label","Not applicable");return;}
      if(detail){
        const b=button(td,text,()=>jump(row),"fy-value");
        // The scoped row heading offers the same action in one Tab stop.
        b.tabIndex=-1;
        b.title=row.timing+(gap ? " · "+row.gaps.join(" · ") : "");
        b.setAttribute("aria-label",label+" · "+(years[k] || "Total")+" · "+text+(mean ? ", inspect captured input" : ", open input"));
      }else td.textContent=text;
    });
  }
  makeRow("Program total",{amounts:totals,total},"fy-program",0);
  for(const group of groups){
    if(group.parents.some(key=>folded.has(key))) continue;
    const descriptor=view.group==="wbs" ? getWbsTemplate(model.wbsTemplateId)?.nodesByKey.get(group.key)?.title?.replace(/ 1\.\.\.n \(Specify\)/g,"")
      : model.inflationTables?.[group.key]?.label;
    const name=group.key==="UNASSIGNED" ? "Unassigned" : group.key;
    makeRow(name+(descriptor ? " · "+descriptor : ""),group,"fy-group",group.depth);
    if(!folded.has(group.key)) for(const line of group.direct) makeRow(line.name,line,"fy-line",group.depth+1);
  }
  grid.scrollTo(...position);
  const footer=put(root,"div",undefined,"fy-caption");
  put(footer,"span",mean ? "Select a line amount to inspect the run’s captured assumptions." : "Select a line amount to edit its source.");
  if(mean) button(footer,"View charts",()=>deskTab("charts"),"fy-link");
  put(footer,"span","Displayed to cents. Copy and CSV include unrounded line amounts only.");
}
