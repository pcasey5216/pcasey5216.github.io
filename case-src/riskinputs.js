// Conditional costs are in estimate BY dollars. Legacy flat bounds remain
// unchanged. Other fits have their own version and deliberately omit those
// bounds, so older validators reject a model they cannot reproduce.
function riskImpactFit(c){
  const bad=(field,error)=>({field,error});
  const money=n=>Number.isFinite(n) && n>=0;
  const shaped=Object.hasOwn(c,"impactSpec");
  const d=shaped ? c.impactSpec : c;
  if(shaped && (!d || typeof d!=="object" || Array.isArray(d) || d.version!==1 ||
     !["TRI","PERT","LOGN_Q","LOGN_CV"].includes(d.kind) || Object.hasOwn(c,"low") || Object.hasOwn(c,"high"))){
    return bad("shape","Choose a supported impact distribution without legacy bounds.");
  }
  const kind=shaped ? d.kind : "UNIF";
  const {low,high,mode}=d;
  if(kind==="UNIF" || kind==="TRI" || kind==="PERT"){
    if(!money(low)) return bad("low","Enter a nonnegative minimum impact.");
    if(!money(high) || low>high) return bad("high","Enter a maximum impact at or above the minimum.");
    if(kind==="UNIF") return {kind,low,high,mean:low/2+high/2};
    if(!money(mode) || mode<low || mode>high) return bad("mode","Enter a mode between the minimum and maximum, inclusive.");
    if(high>Math.sqrt(Number.MAX_VALUE/200000)) return bad("high","Reduce the impact. It exceeds the numeric range for trial statistics.");
    const mean=low===high ? low : kind==="PERT" ? (low+4*mode+high)/6 : (low+mode+high)/3;
    return {kind,low,mode,high,mean};
  }
  const z90=1.2815515655446004;
  let mu,sigma,mean;
  if(kind==="LOGN_Q"){
    if(!money(d.p10) || d.p10===0) return bad("p10","Enter a positive P10 impact.");
    if(!money(d.p90) || d.p90<d.p10) return bad("p90","Enter P90 at or above P10.");
    mu=(Math.log(d.p10)+Math.log(d.p90))/2;
    sigma=(Math.log(d.p90)-Math.log(d.p10))/(2*z90);
    mean=sigma===0 ? d.p10 : Math.exp(mu+sigma*sigma/2);
  }else{
    if(!money(d.mean) || d.mean===0) return bad("mean","Enter a positive arithmetic mean.");
    if(!money(d.cv)) return bad("cv","Enter a nonnegative coefficient of variation in percent.");
    mean=d.mean;
    sigma=Math.sqrt(Math.log1p((d.cv/100)**2));
    mu=Math.log(mean)-sigma*sigma/2;
  }
  // invNorm limits its arguments to [1e-12, 1-1e-12]. Bound the largest
  // possible draw and second moment, and reject silently underflowing fits.
  const limit=Math.log(Number.MAX_VALUE/200000)/2;
  if(!(mu+8*sigma<=limit && mu-8*sigma>Math.log(Number.MIN_VALUE) && mu+sigma*sigma<=limit && mean>0)){
    return bad(kind==="LOGN_Q"?"p90":"cv","Reduce the spread or change the cost scale. This fit exceeds the numeric range for trial statistics.");
  }
  return {kind,mu,sigma,mean};
}

function riskImpactAt(fit,u){
  if(fit.kind==="UNIF") return fit.low+u*(fit.high-fit.low);
  if(fit.kind==="TRI" || fit.kind==="PERT") return boundedCostQuantile(fit.kind,fit.low,fit.mode,fit.high,u);
  return fit.sigma===0 ? fit.mean : Math.exp(fit.mu+fit.sigma*invNorm(u));
}

const riskShapeChoices=[
  ["UNIF","Uniform / fixed"],["TRI","Triangular"],["PERT","Beta-PERT"],
  ["LOGN_Q","Lognormal · P10 / P90"],["LOGN_CV","Lognormal · mean / CV"]
];
function riskImpactDescription(c,money){
  const d=c.impactSpec || c, fit=riskImpactFit(c);
  const title=riskShapeChoices.find(([key])=>key===fit.kind)?.[1];
  if(fit.error) return fit.error;
  if(fit.kind==="UNIF") return d.low===d.high ? "Fixed "+money(d.low) : "Uniform "+money(d.low)+" to "+money(d.high);
  if(fit.kind==="LOGN_Q") return "Lognormal · P10 "+money(d.p10)+" · P90 "+money(d.p90);
  if(fit.kind==="LOGN_CV") return "Lognormal · mean "+money(d.mean)+" · CV "+d.cv+"%";
  return title+" · min "+money(d.low)+" · mode "+money(d.mode)+" · max "+money(d.high);
}

function riskImpactCells(c){
  const d=c.impactSpec || {}, fit=riskImpactFit(c);
  return [fit.kind,d.mode,d.p10,d.p90,d.mean,d.cv,fit.mean,c.probability*fit.mean];
}

function riskShapeFields(c,id){
  const d=c.impactSpec || c, kind=c.impactSpec?.kind || "UNIF";
  const amount=(key,label,value,attr="")=>'<label>'+label+'<input type="number" step="any" min="0" '+attr+
    ' data-risk-field="'+key+'" aria-describedby="'+id+'" value="'+(Number.isFinite(value)?value:"")+'"></label>';
  const params=kind==="LOGN_Q" ? amount("p10","P10 ($ BY)",d.p10)+amount("p90","P90 ($ BY)",d.p90) :
    kind==="LOGN_CV" ? amount("mean","Mean ($ BY)",d.mean)+amount("cv","CV (%)",d.cv) :
    amount("low","Minimum ($ BY)",d.low)+(kind==="UNIF"?"":amount("mode","Mode ($ BY)",d.mode))+amount("high","Maximum ($ BY)",d.high);
  const options=riskShapeChoices.map(([value,name])=>'<option value="'+value+'"'+(kind===value?' selected':'')+'>'+name+'</option>').join("");
  const note={
    UNIF:"All values in range are equally likely. Equal bounds fix the cost.",
    TRI:"The mode is the most likely cost. Both endpoints are bounds.",
    PERT:"The mode has four times the weight of each bound in the mean.",
    LOGN_Q:"P10 and P90 are percentiles. Costs can fall outside this interval.",
    LOGN_CV:"CV is standard deviation divided by the arithmetic mean, as a percent."
  }[kind];
  return '<div class="risk-form">'+amount("probability","Probability (0–1)",c.probability,'max="1"')+
    '<label>Impact distribution<select data-risk-field="shape">'+options+'</select></label></div>'+
    '<div class="risk-form risk-amounts">'+params+'</div><p class="risk-hint">'+(typeof note==="string"?note:"")+'</p>'+
    '<p class="risk-fit" id="'+id+'" role="status" aria-atomic="true"></p>';
}

function riskCasesMarkup(event,i){
  return '<div class="risk-pair">'+["untreated","mitigated"].map(name=>{
    const label=name==="untreated" ? "Before mitigation" : "After mitigation";
    return '<fieldset data-risk-case="'+name+'"><legend>'+label+'<span class="risk-applies">Selected</span></legend>'+
      '<div class="risk-parameters">'+riskShapeFields(event[name],"risk-"+i+"-"+name)+'</div></fieldset>';
  }).join("")+'</div>';
}

function previewRiskCase(box){
  const get=key=>box.querySelector('[data-risk-field="'+key+'"]');
  const shape=get("shape").value;
  const record={};
  const fields=box.querySelectorAll('input[data-risk-field]');
  for(const input of fields){
    record[input.dataset.riskField]=input.valueAsNumber;
    input.removeAttribute("aria-invalid");
  }
  const {probability,...params}=record;
  const fit=riskImpactFit(shape==="UNIF" ? params : {impactSpec:{version:1,kind:shape,...params}});
  const result=box.querySelector(".risk-fit");
  const problem=!(probability>=0 && probability<=1) ? {field:"probability",error:"Use 0 to 1 for probability. Enter 0.25 for 25%."} : fit;
  result.classList.toggle("risk-error",!!problem.error);
  if(problem.error){
    get(problem.field)?.setAttribute("aria-invalid","true");
    result.textContent=problem.error;
    return;
  }
  const fmt=n=>n.toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:0,maximumFractionDigits:2});
  const pct=(100*probability).toLocaleString("en-US",{maximumFractionDigits:4})+"%";
  const weighted=fmt(probability*fit.mean);
  result.textContent="Mean if it occurs "+fmt(fit.mean)+" × "+pct+" = ";
  const expected=document.createElement("strong");
  expected.textContent=weighted+" expected BY";
  result.append(expected);
  if(fit.sigma>1.5) result.append(" Wide tail. Check convergence across larger runs and different seeds.");
}
function refreshRiskCases(panel){
  for(const row of panel.querySelectorAll("[data-risk-index]")){
    const active=row.querySelector('[data-risk-field="activeCase"]').value;
    for(const box of row.querySelectorAll("[data-risk-case]")){
      box.classList.toggle("risk-active",active===box.dataset.riskCase);
      box.querySelector(".risk-applies").hidden=active!==box.dataset.riskCase;
      previewRiskCase(box);
    }
  }
}

function changeRiskShape(c,kind,box){
  // Carry across identical meanings only. For example, never reuse the
  // minimum and maximum as lognormal percentiles or invent a missing mode.
  const previous=c.impactSpec || c;
  const bounds={low:previous.low??null,high:previous.high??null};
  delete c.impactSpec;
  delete c.low;
  delete c.high;
  if(kind==="UNIF") Object.assign(c,bounds);
  else{
    const params=kind==="LOGN_CV" ? {mean:null,cv:null} : kind==="LOGN_Q" ? {p10:null,p90:null} : {...bounds,mode:previous.mode??null};
    c.impactSpec={version:1,kind,...params};
  }
  const id=box.querySelector(".risk-fit").id;
  box.querySelector(".risk-parameters").innerHTML=riskShapeFields(c,id);
  box.querySelector('[data-risk-field="shape"]').focus({preventScroll:true});
}

function setupRiskInputs(wrapper){
  const panel=wrapper.querySelector("#riskEvents");
  panel.addEventListener("input",e=>{
    const box=e.target.closest("[data-risk-case]");
    if(box && e.target.type==="number") previewRiskCase(box);
  });
}
