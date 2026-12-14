// Convert alternative elicitation inputs to existing cost-line percentages.
// Use the same P10/P90 normal score and zero-censor convention as sampleFromDist.
function lineFitValues(dist,base,method,a,b){
  const error=(message,field=1)=>({error:message,field});
  if(!Number.isFinite(base)||base<=0)return error("Set a positive numeric or formula base before fitting.",0);
  if(!Number.isFinite(a))return error("Complete the first amount with a finite number.");
  const normal=dist==="NORM", log=dist==="LOGN_Q", z=1.2815515655446004;
  const limit=Math.sqrt(Number.MAX_VALUE/200000);
  if(!normal&&!Number.isFinite(b))return error("Complete the second amount with a finite number.",2);
  let lowPct,highPct;
  if(normal){
    if(a<0)return error("Standard deviation and CV must be zero or greater.");
    const cv=method==="cv"?a:a/base*100;
    lowPct=-2*cv;
    highPct=2*cv;
  }else{
    if(log){
      if(a<=0)return error("Enter a positive dollar amount.");
      if(method==="moments"){
        if(b<0)return error("CV must be zero or greater.",2);
        const variance=Math.log1p((b/100)**2);
        const median=a*Math.exp(-variance/2), factor=Math.exp(z*Math.sqrt(variance));
        if(b>0&&factor===1)return error("CV is too small to represent. Enter zero or increase CV.",2);
        a=median/factor; b=median*factor;
      }else if(b<a)return error("P90 must be at least P10.",2);
    }else if(["TRI","PERT","UNIF"].includes(dist)){
      if(a<0||a>base)return error("The minimum must be between zero and the base.");
      if(b<base)return error("The maximum must be at least the base.",2);
    }else return error("Choose a distribution that supports fitting.",0);
    lowPct=(a-base)/base*100;
    highPct=(b-base)/base*100;
  }
  const low=base*(1+lowPct/100),high=base*(1+highPct/100);
  const rangeError=()=>error("The spread or scale is outside numeric precision. Use less extreme amounts.");
  if(![lowPct,highPct,low,high].every(Number.isFinite)||high>limit||base>limit||high<low)return rangeError();
  if(normal){
    const sd=(high-low)/4;
    if(base+8*sd>limit||(a>0 && sd===0))return rangeError();
    return {lowPct,highPct,sd,cv:sd/base*100};
  }
  // Very small percentiles relative to the base can round to a zero endpoint.
  if(Math.abs(low-a)>1e-9*a||Math.abs(high-b)>1e-9*b||(a<b&&low===high))return rangeError();
  if(log){
    if(low<=0||lowPct<=-100)return rangeError();
    const mu=(Math.log(low)+Math.log(high))/2, sigma=(Math.log(high)-Math.log(low))/(2*z);
    if(mu+8*sigma>Math.log(limit)||mu+sigma*sigma>Math.log(limit)||mu-8*sigma<Math.log(Number.MIN_VALUE))return rangeError();
    const cv=Math.sqrt(Math.expm1(sigma*sigma))*100;
    if(!Number.isFinite(cv)||(sigma===0&&low!==high))return rangeError();
    return {lowPct,highPct,low,high,median:Math.exp(mu),mean:Math.exp(mu+sigma*sigma/2),cv};
  }
  const mean=dist==="TRI"?(low+base+high)/3:dist==="PERT"?(low+4*base+high)/6:(low+high)/2;
  return {lowPct,highPct,low,high,mean};
}

function setupLineFit(wrapper){
  const dialog=document.createElement("dialog");
  dialog.id="lineFit";
  dialog.setAttribute("aria-labelledby","fitHeading");
  dialog.setAttribute("aria-describedby","fitSource fitAdvice");
  dialog.innerHTML='<form novalidate><div class="fit-body">'+
    '<h2 id="fitHeading"></h2><p id="fitSource"></p><p id="fitAdvice"></p>'+
    '<label id="fitMethodRow">Specify using<select id="fitMethod"></select></label>'+
    '<div id="fitFields"><label><span></span><input id="fitA" type="number" step="any" min="0" aria-describedby="fitError"></label>'+
    '<label><span></span><input id="fitB" type="number" step="any" min="0" aria-describedby="fitError"></label></div>'+
    '<p id="fitError" role="alert"></p><dl id="fitPreview" aria-live="polite"></dl>'+
    '<p id="fitScale">CASE saves Low % and High %. Amounts scale with changes to the base, including new formula results. Enable cost uncertainty to sample them.</p>'+
    '</div><div class="fit-actions"><button type="button" id="fitCancel">Cancel</button>'+
    '<button type="submit" class="primary" id="fitSave">Save fit</button></div></form>';
  wrapper.append(dialog);
  const method=$("#fitMethod"), a=$("#fitA"), b=$("#fitB"), save=$("#fitSave");
  const money=x=>x>0&&x<.01?"$"+x.toPrecision(4):x.toLocaleString("en-US",{style:"currency",currency:"USD"});
  const pct=x=>Number(x.toPrecision(7))+"%";
  const names={TRI:"Triangular",PERT:"Beta-PERT",UNIF:"Uniform",NORM:"Normal",LOGN_Q:"Lognormal",LOGN:"Legacy lognormal",DET:"Fixed cost"};
  const help={
    TRI:"Enter the minimum and maximum. The base is the mode.",
    PERT:"Enter the minimum and maximum. The mean weights the mode, your base, four times as heavily as either endpoint.",
    UNIF:"All values between the endpoints are equally likely. The range must include the base.",
    NORM:"The underlying mean is the base. CASE uses ±2 standard deviations for Low and High. Draws below zero become zero, which can raise the simulated mean. CV is standard deviation divided by the underlying mean.",
    LOGN_Q:"P10 and P90 are percentiles. Costs can fall outside them. CV is standard deviation divided by the arithmetic mean. The base remains the point estimate.",
    LOGN:"This historical method keeps the base as the median and uses the endpoint ratio for spread. To fit two percentiles or a mean and CV, select the fitted lognormal option in the grid.",
    DET:"This line uses its base cost with no additional spread. Select an uncertain distribution in the grid to fit it."
  };
  let row,line,base,dist,fit,opener,changed;
  function preview(){
    fit=lineFitValues(dist,base,method.value,a.valueAsNumber,b.valueAsNumber);
    a.setAttribute("aria-invalid",String(fit.field===1));
    b.setAttribute("aria-invalid",String(fit.field===2));
    $("#fitError").textContent=fit.error||"";
    save.disabled=!!fit.error||!changed;
    const output=$("#fitPreview");
    output.replaceChildren();
    if(fit.error)return;
    const put=(name,value)=>{
      const term=document.createElement("dt"),data=document.createElement("dd");
      term.textContent=name;data.textContent=value;output.append(term,data);
    };
    if(dist==="NORM"){
      put("Underlying SD",money(fit.sd));put("Underlying CV",pct(fit.cv));
    }else{
      if(dist==="LOGN_Q"){
        put("P10 / P90",money(fit.low)+" / "+money(fit.high));
        put("Median",money(fit.median));put("CV",pct(fit.cv));
      }
      put("Arithmetic mean",money(fit.mean));
    }
    put("Low / High on save",pct(fit.lowPct)+" / "+pct(fit.highPct));
  }
  function fields(){
    const normal=dist==="NORM",log=dist==="LOGN_Q",moments=method.value==="moments";
    const low=base*(1+line.lowPct/100),high=base*(1+line.highPct/100);
    const sd=(Math.max(high,base)-Math.min(low,base))/4;
    const current=fit&&!fit.error?fit:lineFitValues(dist,base,normal?"sd":"bounds",normal?sd:low,high);
    const input=(el,label,value)=>{
      el.previousElementSibling.textContent=label;
      el.value=Number.isFinite(value)?value:"";
    };
    if(normal){
      if(method.value==="cv")input(a,"CV (%)",current.cv);
      else input(a,"Standard deviation ($)",current.sd);
    }else if(moments){
      input(a,"Arithmetic mean ($)",current.mean);input(b,"CV (%)",current.cv);
    }else{
      input(a,log?"P10 ($)":"Minimum ($)",current.low??low);
      input(b,log?"P90 ($)":"Maximum ($)",current.high??high);
    }
    b.parentElement.hidden=normal;
    preview();
  }
  wrapper.querySelector("#linesTbody").addEventListener("click",e=>{
    const button=e.target.closest('[data-act="lineFit"]');
    if(!button)return;
    opener=button;
    row=button.closest("tr");
    line=state.lines.find(l=>l.id===row.dataset.id);
    if(!line)return;
    dist=line.dist;
    base=getLineBaseDeterministic(line,buildLineVarLookup(line));
    const editable=["TRI","UNIF","PERT","NORM","LOGN_Q"].includes(dist)&&base>0&&Number.isFinite(base);
    $("#fitHeading").textContent=names[dist]+(editable?" fit":"");
    $("#fitSource").textContent=[line.name||line.wbs,"Base FY"+state.settings.baseYearFY,Number.isFinite(base)?money(base):"No valid base",line.baseMode==="FORMULA"?"Formula":""].filter(Boolean).join(" · ");
    $("#fitAdvice").textContent=help[dist];
    $("#fitCancel").textContent=editable?"Cancel":"Close";
    for(const el of [save,$("#fitFields"),$("#fitScale"),$("#fitPreview")])el.hidden=!editable;
    const choices=dist==="NORM"?[["sd","Standard deviation"],["cv","Coefficient of variation"]]:
      dist==="LOGN_Q"?[["bounds","P10 and P90"],["moments","Arithmetic mean and CV"]]:[];
    $("#fitMethodRow").hidden=!editable||!choices.length;
    method.replaceChildren(...choices.map(([key,label])=>new Option(label,key)));
    fit=null;changed=false;save.disabled=true;
    if(editable)fields();
    else $("#fitError").textContent=["DET","LOGN"].includes(dist)?"":"Set a positive numeric or formula base before fitting.";
    dialog.showModal();
    (editable?a:$("#fitCancel")).focus();
  });
  method.addEventListener("change",fields);
  for(const el of [a,b])el.addEventListener("input",()=>{changed=true;preview();});
  $("#fitCancel").onclick=()=>dialog.close();
  dialog.addEventListener("close",()=>opener?.focus({preventScroll:true}));
  dialog.querySelector("form").onsubmit=e=>{
    e.preventDefault();
    if(save.hidden||save.disabled)return;
    preview();
    if(save.disabled)return;
    if(!state.lines.includes(line)||line.dist!==dist||base!==getLineBaseDeterministic(line,buildLineVarLookup(line))){
      $("#fitError").textContent="The line changed. Close and reopen Fit to review its current values.";
      return;
    }
    if(fit.lowPct!==line.lowPct||fit.highPct!==line.highPct){
      pushUndo("Fit cost line distribution");
      for(const field of ["lowPct","highPct"]){
        line[field]=fit[field];
        row.querySelector('[data-k="'+field+'"]').value=fit[field];
      }
      const lookup=buildLineVarLookup(line);
      applyLineRowUI(row,line,lookup);
      if(state.settings.distPreview)drawDistPreview(row.querySelector(".distPrev"),line,lookup);
      saveState();renderHealth();deskSchedule();
    }
    dialog.close();
  };
}
