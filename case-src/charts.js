// Plots use captured totals, never the editable grid. The briefing embeds a
// standalone, script-free SVG with the same series and run labels.
const plotState={kind:"cdf",overlay:true};
function casePlot(result,kind,baseline=null){
  const {summary:s,totals,meta:m,fy}=result;
  const fmt=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:2}).format(n);
  const txt=(x,y,v,anchor="middle",size=13,color="#354e5b")=>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${escapeHtml(String(v))}</text>`;
  const rule=(x,y,a,b,stroke="#d9e3e6",extra="")=>`<path d="M${x} ${y}L${a} ${b}" fill="none" stroke="${stroke}" ${extra}/>`;
  const bar=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  const teal="#08786c", plum="#65518c";
  const title={cdf:"Cumulative probability",hist:"Distribution of total cost",fy:"Fiscal-year profile",rank:"Association with total cost"}[kind];
  const subtitle=m.outputBasis+" USD · Base FY"+m.baseYearFY+" · "+m.iterations.toLocaleString("en-US")+" trials · "+m.sampling+" · Run "+m.runId.slice(0,8);
  if(!totals?.length && ["cdf","hist"].includes(kind))return "";
  const left=78,right=760,top=77,bottom=344,w=right-left,h=bottom-top;
  let body=txt(22,29,title,"start",18,"#162e3c")+txt(22,51,subtitle,"start",13);
  let note="";
  const grid=(label,steps=5)=>{
    for(let i=0;i<=steps;i++){
      const y=bottom-i*h/steps;
      body+=rule(left,y,right,y)+txt(left-10,y+4,label(i/steps),"end");
    }
  };
  if(kind==="rank"){
    const drivers=(result.rankDrivers||[]).filter(d=>Number.isFinite(d.rho)).slice(0,8);
    const mid=500;
    body+=rule(mid,top,mid,bottom);
    drivers.forEach((d,i)=>{
      const y=top+i*32+3;
      const width=Math.abs(d.rho)*202;
      body+=txt(24,y+14,d.name.length>33?d.name.slice(0,32)+"…":d.name,"start");
      body+=bar(mid-(d.rho<0?width:0),y,width,19,d.rho<0?plum:teal);
      body+=txt(764,y+14,d.rho.toFixed(3),"end");
    });
    if(!drivers.length)body+=txt(390,190,"No variable cost ranks available.");
    for(const r of [-1,0,1])body+=txt(mid+r*202,364,r);
    note="Spearman ρ measures association. Shared inputs can move several lines together.";
  }else if(kind==="fy"){
    const n=fy.keys.length, stride=w/n;
    const max=Math.max(1,...fy.mean,...fy.p80);
    grid(t=>fmt(max*t),4);
    const y=v=>bottom-h*v/max;
    const mid=i=>left+(i+.5)*stride;
    fy.keys.forEach((key,i)=>{
      body+=bar(mid(i)-stride*.29,y(fy.mean[i]),stride*.58,bottom-y(fy.mean[i]),teal);
      if(i%Math.ceil(n/10)===0)body+=txt(mid(i),bottom+22,key);
    });
    fy.p80.forEach((v,i)=>{
      if(i)body+=rule(mid(i-1),y(fy.p80[i-1]),mid(i),y(v),plum,'stroke-width="2"');
      body+=`<circle cx="${mid(i)}" cy="${y(v)}" r="4" fill="${plum}"/>`;
    });
    note="Bars show annual means. Dots show marginal FY P80. Use total trials for program P80.";
  }else{
    const overlay=kind==="cdf"?baseline?.totals:null;
    let lo=Math.min(totals[0],overlay?.[0]??Infinity),hi=Math.max(totals.at(-1),overlay?.at(-1)??-Infinity);
    const flat=lo===hi;
    if(flat){const padding=Math.max(1,hi*.1);lo=Math.max(0,lo-padding);hi+=padding;}
    const x=v=>left+w*(v-lo)/(hi-lo);
    for(let i=0;i<=5;i++){
      const v=lo+i*(hi-lo)/5;
      body+=txt(x(v),bottom+22,fmt(v));
    }
    if(kind==="hist"){
      const n=flat?1:34;
      const counts=Array(n).fill(0);
      for(const cost of totals)counts[Math.min(n-1,Math.floor(n*(cost-lo)/(hi-lo)))]++;
      const max=Math.ceil(Math.max(...counts)/4)*4;
      grid(v=>Math.round(max*v).toLocaleString("en-US"),4);
      counts.forEach((c,i)=>{
        const height=h*c/max;
        body+=bar(flat?x(totals[0])-9:left+i*w/n+1,bottom-height,flat?18:w/n-2,height,teal);
      });
      note=flat?"All trials have the same cost.":"Trial counts in 34 equal-width intervals of total cost.";
    }else{
      grid(v=>Math.round(v*100)+"%");
      const y=p=>bottom-p*h;
      const curve=(values,color,dashed)=>{
        // Raster-width compression retains both ends of each vertical step.
        let d="M"+left+" "+bottom;
        for(let i=0;i<values.length;){
          const px=Math.round(x(values[i])*2)/2;
          while(i<values.length && Math.round(x(values[i])*2)/2===px)i++;
          d+="H"+px+"V"+y(i/values.length).toFixed(2);
        }
        return `<path d="${d}H${right}" fill="none" stroke="${color}" stroke-width="2.8" ${dashed?'stroke-dasharray="7 5"':""}/>`;
      };
      body+=curve(totals,teal,false);
      if(overlay)body+=curve(overlay,plum,true);
      const rank=upperBound(totals,s.p80)/totals.length;
      const px=x(s.p80),py=y(rank);
      body+=rule(px,py,px,bottom,teal,'stroke-dasharray="4 4"')+
        `<circle cx="${px}" cy="${py}" r="5" fill="${teal}" stroke="#fff" stroke-width="2"/>`+
        txt(px+(px<642?12:-12),py+(px<642 || py<105?24:-14),"P80  "+fmt(s.p80),px<642?"start":"end",14,teal);
      note=overlay?"Solid = current run   ·   Dashed = pinned "+baseline.meta.runId.slice(0,8)+" ("+overlay.length.toLocaleString("en-US")+" trials)":"Share of trials at or below each total cost, including ties.";
    }
  }
  return `<svg viewBox="0 0 800 414" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(title+" · "+subtitle)}" font-family="Segoe UI, Arial, sans-serif"><rect width="800" height="414" fill="#fff"/>${body}${txt(22,399,note,"start",13)}</svg>`;
}
function renderDeskCharts(){
  const plots=$("#plots");
  if(!$("#plotControls")){
    plots.insertAdjacentHTML("afterbegin",`<div id="plotControls"><div id="plotKind" role="group" aria-label="Chart">
      <button data-plot="cdf">S-curve</button><button data-plot="hist">Distribution</button><button data-plot="fy">FY profile</button><button data-plot="rank">Drivers</button></div>
      <button id="savePlot">Save SVG</button></div><div id="plotArea"></div><div id="plotLinks">
      <label id="pinOverlay"><input id="overlayCheck" type="checkbox" checked> Show pinned baseline</label>
      <button id="plotData">View data</button><button id="plotFiscal">FY Profile →</button><button id="plotCompare">Compare Runs →</button></div>`);
    for(const button of $("#plotKind").children)button.onclick=()=>{plotState.kind=button.dataset.plot;renderDeskCharts();};
    $("#overlayCheck").onchange=e=>{plotState.overlay=e.target.checked;renderDeskCharts();};
    $("#plotCompare").onclick=()=>deskTab("compare");
    $("#plotFiscal").onclick=()=>{fiscalView.mode=state.lastMeta?.inputs?"mean":"point";deskTab("fiscal");};
    $("#plotData").onclick=()=>{
      const id={cdf:"cdfCanvas-data",hist:"histCanvas-data",fy:"fyTable",rank:"rankDriversDetails"}[plotState.kind];
      const target=document.getElementById(id);
      deskReveal(target);
      refreshOutputCanvasesOnToggle();
      target?.scrollIntoView({block:"center"});
      if(target){target.tabIndex=-1;target.focus({preventScroll:true});}
    };
    $("#savePlot").onclick=()=>downloadTextFile($("#plotArea svg").outerHTML,"CASE-"+state.lastMeta.runId+"-"+plotState.kind+".svg","image/svg+xml;charset=utf-8");
  }
  const r=getLastResultsForExport(),p=pinnedComparison();
  const valid=r?.meta?.runId && r.meta.iterations;
  const kind=plotState.kind;
  const allow=kind==="cdf" && valid && r.totals?.length && p?.totals?.length && p.meta.runId!==r.meta.runId &&
    ["units","outputBasis","baseYearFY","methodVersion","quantileConvention"].every(k=>r.meta[k]===p.meta[k]);
  $("#pinOverlay").hidden=!allow;
  for(const button of $("#plotKind").children)button.setAttribute("aria-pressed",String(button.dataset.plot===kind));
  const svg=valid?casePlot(r,kind,allow&&plotState.overlay?p:null):"";
  $("#plotArea").innerHTML=svg||'<p>'+(r?'Rerun to restore the trial distribution. Fiscal-year results remain in the saved summary.':'Run the estimate to see its cost distribution and funding confidence.')+'</p>';
  $("#savePlot").disabled=$("#plotData").disabled=!svg;
  $("#chartReview").disabled=!valid;
  $("#summaryGrid").hidden=!valid;
  if(svg && $("#runTables").open)refreshOutputCanvasesOnToggle();
}
function setupCharts(){
  const details=document.createElement("details");
  details.id="runTables";
  details.innerHTML="<summary>Run tables, WBS roll-ups and convergence</summary>";
  $("#panel-charts").append(details);
  details.append($("#cardOutputs"));
  details.addEventListener("toggle",()=>{if(details.open)refreshOutputCanvasesOnToggle();});
  const extra=document.createElement("details");
  extra.id="driverDetails";
  extra.innerHTML="<summary>Driver rankings and assumptions</summary>";
  const driver=$("#driversTable").closest(".tableWrap");
  driver.before(extra);
  while(extra.nextSibling)extra.append(extra.nextSibling);
  $("#briefingToolsCard .cardHeader h2").textContent="Funding decision";
  const review=document.createElement("button");
  review.type="button";review.id="chartReview";review.className="btn";review.disabled=true;
  review.textContent="Review & create PowerPoint";
  review.onclick=()=>openRunReview(review,state.lastMeta?.runId,true);
  $("#decisionSummary").after(review);
  $("#briefingNote").textContent="USD";
  $("#rankDriversHint").textContent="Spearman rank correlation measures association with total cost. Shared inputs can affect several lines. It does not establish causality or isolate a single input.";
}
