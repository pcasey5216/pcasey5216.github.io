// WBS and grid sizing are per-browser preferences. Never edit scenario or run data.
function setupSizing(wrapper){
  const bench=wrapper.querySelector("#workbench"), table=wrapper.querySelector("#linesTable");
  const sheet=wrapper.querySelector("#deskSheet"), scroller=wrapper.querySelector("#linesTableWrap");
  const rows=wrapper.querySelector("#branchRows"), narrow=matchMedia("(max-width:960px)");
  const phone=matchMedia("(max-width:680px)");
  const key=UI_PREF_KEY+":sizing";
  // Header order follows the editable worksheet. Leave the row-selector column fixed.
  // Each column owns one width across cost, schedule and all-columns views.
  const columns=[
    ["select",32,0],["name",198,5],["wbs",82,2],["appn",78,1],["inflation",105,1],
    ["base",152,3],["distribution",130,2],["preview",134,1],["group",106,1],
    ["low",68,1],["high",70,1],["start",144,1],["end",144,1],["phase",170,3],
    ["ramp",89,1],["skew",86,1],["actions",118,0],["status",68,0]
  ].map(([id,base,weight],i)=>{
    const header=table.tHead.rows[0].cells[i];
    const label=header.textContent.replace("?","").trim();
    return {id,header,label,base,weight};
  });
  const tree={id:"tree"};
  const trigger=document.createElement("button");
  trigger.type="button";
  trigger.id="sheetLayout";
  trigger.textContent="Layout";
  trigger.title="Adjust the WBS pane and cost line column sizes";
  trigger.setAttribute("aria-expanded","false");
  trigger.setAttribute("aria-controls","sheetSizing");
  const heading=sheet.querySelector(".sheet-title");
  heading.insertBefore(trigger,wrapper.querySelector("#deskColumns"));
  const panel=document.createElement("div");
  panel.id="sheetSizing";
  panel.hidden=true;
  panel.innerHTML='<label>Resize <select id="whichSize"></select></label>'+
    '<label>Pixels <input id="sizePixels" type="number" inputmode="numeric" step="1"></label>'+
    '<button type="button" id="sizeReset">Reset all</button>'+
    '<p>Drag a divider or use its arrow keys. Hold Shift for larger steps. Double-click or press Enter on a divider to restore its default.</p>';
  heading.after(panel);
  const which=panel.querySelector("#whichSize"), pixels=panel.querySelector("#sizePixels");
  let sizes={}, targets=[], drag=null;
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    if(saved && typeof saved==="object" && !Array.isArray(saved)) sizes=saved;
  }catch{}
  function save(){
    try{ storageAccess.write(key,JSON.stringify(sizes)); }catch{} // Session-only if storage is unavailable.
  }
  const prefs=()=>phone.matches?"phone":"desktop";
  const pick=()=>targets.find(t=>t.id===which.value)||tree;
  const limit=(t,value)=>Math.round(Math.min(t.max,Math.max(t.min,value)));
  const preferred=t=>Number.isFinite(sizes[t.key])?limit(t,sizes[t.key]):t.normal;
  function showNumber(){
    const t=pick();
    pixels.min=t.min;
    pixels.max=t.max;
    pixels.value=t.size;
    pixels.title=t.min+" to "+t.max+" pixels";
  }
  function syncPanel(){
    const current=pick();
    if(which.options.length!==targets.length ||
        targets.some((t,i)=>which.options[i].value!==t.id || which.options[i].text!==t.label)){
      which.replaceChildren(...targets.map(t=>new Option(t.label,t.id)));
      which.value=current.id;
    }
    if(document.activeElement!==pixels) showNumber();
  }
  function announce(t){
    const el=t.grip;
    el.setAttribute("aria-valuemin",t.min);
    el.setAttribute("aria-valuemax",t.max);
    el.setAttribute("aria-valuenow",t.size);
    el.setAttribute("aria-valuetext",t.size+" pixels");
  }
  function layout(){
    if(!bench.clientWidth) return; // ResizeObserver runs again when the tab becomes visible.
    const stacked=narrow.matches, small=phone.matches;
    Object.assign(tree,stacked?{
      key:"treeHeight",label:"WBS height",min:68,max:Math.max(170,Math.min(560,Math.round(innerHeight*.6))),
      normal:small?123:154
    }:{
      key:"treeWidth",label:"WBS width",min:296,max:Math.min(800,bench.clientWidth-528),
      normal:innerWidth<=1160?305:Math.min(460,Math.max(324,Math.round(innerWidth*.26)))
    });
    tree.size=preferred(tree);
    tree.grip.setAttribute("aria-orientation",stacked?"horizontal":"vertical");
    tree.grip.setAttribute("aria-label",tree.label);
    if(stacked) rows.style.height=tree.size+"px";
    else rows.style.removeProperty("height");
    bench.style.setProperty("--wbs-size",tree.size+"px");
    announce(tree);
    const visible=columns.filter(t=>getComputedStyle(t.header).display!=="none");
    targets=[tree,...visible.slice(1)];
    // Distribute spare width independently of saved overrides so dragging a divider
    // never moves the leading edge of that column. Hidden columns take no space.
    const available=scroller.clientWidth;
    let remaining=available, weight=0;
    for(const t of visible){
      t.key=prefs()+"_"+t.id;
      t.min=t.base;
      t.max=640;
      if(t.id==="name"){
        t.min=small?108:134;
        t.max=small?420:Math.min(680,Math.floor(available*.56));
      }
      t.normal=small && t.id==="name"?Math.min(270,Math.max(108,available-184)):
        small && t.id==="actions"?144:t.base;
      remaining-=t.normal;
      weight+=t.weight;
    }
    let total=0;
    for(const t of visible){
      if(t.weight && remaining>0){
        const extra=Math.min(t.max-t.normal,Math.round(remaining*t.weight/weight));
        t.normal+=extra;
        remaining-=extra;
        weight-=t.weight;
      }
      t.size=t.grip?preferred(t):t.normal;
      t.header.style.setProperty("width",t.size+"px","important");
      if(t.grip)announce(t);
      table.style.setProperty("--col-"+t.id,t.size+"px");
      total+=t.size;
    }
    table.style.width=total+"px";
    scroller.style.scrollPaddingLeft=small?"0":columns[1].size+"px";
    syncPanel();
  }
  function change(t,value,commit=true){
    if(value==null) delete sizes[t.key];
    else sizes[t.key]=limit(t,value);
    layout();
    if(commit)save();
  }
  function grip(t){
    const el=document.createElement("span");
    el.className="sizeGrip";
    el.setAttribute("role","separator");
    el.setAttribute("aria-orientation","vertical");
    el.setAttribute("aria-controls",t===tree?"structure":"linesTable");
    el.setAttribute("aria-label",t===tree?"WBS width":t.label+" column width");
    el.title="Drag or use arrow keys to resize. Double-click or press Enter to reset.";
    el.tabIndex=0;
    t.grip=el;
    if(t===tree){
      el.id="wbsDivider";
      bench.insertBefore(el,sheet);
    }else{
      el.dataset.column=t.id;
      t.header.append(el);
    }
    el.addEventListener("focus",()=>{ which.value=t.id; showNumber(); });
    el.addEventListener("keydown",e=>{
      if(drag){
        if(e.key==="Escape"){ e.preventDefault(); finish(true); }
        return;
      }
      const vertical=t===tree && narrow.matches, step=e.shiftKey?32:8;
      if(e.key===(vertical?"ArrowUp":"ArrowLeft"))change(t,t.size-step);
      else if(e.key===(vertical?"ArrowDown":"ArrowRight"))change(t,t.size+step);
      else if(e.key==="Home")change(t,t.min);
      else if(e.key==="End")change(t,t.max);
      else if(e.key==="Enter")change(t,null);
      else return;
      e.preventDefault();
      e.stopPropagation();
      if(t!==tree)el.scrollIntoView({block:"nearest",inline:"nearest"});
    });
    el.addEventListener("dblclick",e=>{ e.preventDefault();change(t,null); });
    const owns=e=>drag?.el===el && drag.id===e.pointerId;
    el.addEventListener("pointerdown",e=>{
      if(!e.isPrimary || e.button!==0 || drag)return;
      e.preventDefault();
      el.focus({preventScroll:true});
      el.setPointerCapture(e.pointerId);
      const axis=t===tree && narrow.matches?"clientY":"clientX";
      drag={el,id:e.pointerId,axis,start:e[axis],size:t.size,prior:sizes[t.key],key:t.key};
      el.classList.add("sizing");
    });
    el.addEventListener("pointermove",e=>{
      if(!owns(e))return;
      if(t.key!==drag.key){ finish(true); return; }
      const delta=e[drag.axis]-drag.start;
      if(delta || t.size!==drag.size)change(t,drag.size+delta,false);
    });
    function finish(cancelled){
      const {key,id,prior}=drag;
      drag=null;
      el.classList.remove("sizing");
      if(el.hasPointerCapture(id))el.releasePointerCapture(id);
      if(cancelled){
        if(prior===undefined)delete sizes[key]; else sizes[key]=prior;
        layout();
      }else save();
    }
    el.addEventListener("pointerup",e=>{ if(owns(e))finish(false); });
    for(const type of ["pointercancel","lostpointercapture"]){
      el.addEventListener(type,e=>{ if(owns(e))finish(true); });
    }
  }
  grip(tree);
  columns.slice(1).forEach(grip);
  trigger.addEventListener("click",()=>{
    panel.hidden=!panel.hidden;
    trigger.setAttribute("aria-expanded",String(!panel.hidden));
    if(!panel.hidden){ layout(); which.focus(); }
  });
  panel.addEventListener("keydown",e=>{
    if(e.key==="Escape"){
      e.preventDefault();e.stopPropagation();trigger.click();trigger.focus();
    }
    if(e.target===pixels && e.key==="Enter"){ e.preventDefault();pixels.blur();pixels.focus(); }
  });
  which.addEventListener("change",showNumber);
  pixels.addEventListener("change",()=>{
    if(Number.isFinite(pixels.valueAsNumber)) change(pick(),pixels.valueAsNumber);
    showNumber();
  });
  panel.querySelector("#sizeReset").addEventListener("click",()=>{
    sizes={}; layout(); save();
  });
  table.classList.add("sized");
  layout();
  const observer=new ResizeObserver(layout);
  observer.observe(bench);
  observer.observe(scroller);
  const visibility=new MutationObserver(layout);
  visibility.observe(table,{attributes:true,attributeFilter:["data-view"]});
  visibility.observe(document.body,{attributes:true,attributeFilter:["class"]});
  window.addEventListener("resize",layout);
}
