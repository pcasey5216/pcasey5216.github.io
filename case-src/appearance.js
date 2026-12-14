function setupAppearance(wrapper){
  const key=UI_PREF_KEY+":appearance";
  const device=matchMedia("(prefers-color-scheme: dark)");
  const label=document.createElement("label");
  label.className="appearance";
  label.innerHTML='<span>Appearance</span><select id="appearance" aria-label="Appearance" title="Choose light, dark or system appearance"><option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option></select>';
  wrapper.querySelector("#deskHelp").insertBefore(label,$("#tourMenu"));
  const select=label.querySelector("select");
  function apply(){
    const mode=select.value==="system" ? (device.matches?"dark":"light") : select.value;
    document.body.dataset.theme=mode;
    select.title="Appearance · "+mode+" mode"+(select.value==="system"?" (system)":"");
  }
  try{
    const pref=localStorage.getItem(key);
    if(["system","light","dark"].includes(pref)) select.value=pref;
  }catch{}
  select.addEventListener("change",()=>{
    apply();
    try{ storageAccess.write(key,select.value); }catch{}
  });
  device.addEventListener("change",apply);
  apply();
  setupWorksheetMenus(wrapper);
}

function setupWorksheetMenus(wrapper){
  const dl=wrapper.querySelector("#dlMenu");
  const button=dl.querySelector("summary");
  button.setAttribute("aria-haspopup","menu");
  dl.addEventListener("keydown",e=>{
    if(e.key==="Escape" && dl.open){
      e.preventDefault();dl.open=false;button.focus();return;
    }
    if(!["ArrowDown","ArrowUp","Home","End"].includes(e.key)) return;
    e.preventDefault();dl.open=true;
    const choices=Array.from(dl.querySelectorAll("button:enabled"));
    const i=choices.indexOf(document.activeElement),last=choices.length-1;
    const next=e.key==="Home"?0:e.key==="End"?last:e.key==="ArrowUp"?(i<=0?last:i-1):(i===last?0:i+1);
    choices[next]?.focus();
  });
  dl.addEventListener("click",e=>{
    if(e.target.closest(".menuItem")) button.focus({preventScroll:true});
  });
  const tip=$("#tooltipPop");
  for(const el of wrapper.querySelectorAll("span.dot[data-tip],.glossDot[data-glosskey]")){
    if(el.closest("button,summary,a,[role=button]"))continue;
    el.tabIndex=0;
    el.setAttribute("role","button");
    el.setAttribute("aria-controls","tooltipPop");
    el.addEventListener("keydown",e=>{
      if(e.key!=="Enter" && e.key!==" ")return;
      e.preventDefault();
      showTip(el,{pin:true});
      tip.querySelector("button")?.focus({preventScroll:true});
    });
  }
  document.addEventListener("keydown",e=>{
    if(e.key!=="Escape" || !__tipState.active)return;
    const origin=__tipState.target;
    if(tip.contains(document.activeElement)) origin?.focus({preventScroll:true});
    hideTip({force:true});
  },true);
  for(const event of ["pointerdown","focusin"])document.addEventListener(event,e=>{
    if(dl.open&&!dl.contains(e.target)) dl.open=false;
    if(__tipState.pinned&&!tip.contains(e.target)&&!__tipState.target?.contains(e.target)) hideTip({force:true});
  },true);
}
