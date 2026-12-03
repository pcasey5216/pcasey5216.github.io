'use strict';
(() => {
const projects=[
 {id:'cost-risk-lab',n:'01',name:'Cost Risk Lab',short:'Cost Risk Lab',type:'Interactive Handbook Companion',row:'Joint Cost and Schedule Risk',groups:['risk','teach'],tags:'JA CSRUH Monte Carlo S-curve covariance joint confidence P80 dependency',
  desc:'Explore cost and schedule uncertainty with a fictional project. Run trials and see which outcomes meet both the funding cap and the deadline.',
  prompt:'Keep the deadline fixed and increase the budget. Can funding alone get you to 80% joint confidence? Then try moving the deadline.',
  url:'https://cost-risk-lab-pilot.pcasey5216.chatgpt.site/', art:'risk',caption:'Paired Cost and Schedule Trials'},
 {id:'scope-creep',n:'02',name:'Scope Creep',short:'Scope Creep',type:'Playable Training Game',row:'Requirements and Scope',groups:['estimate','teach'],tags:'WBS interview game work breakdown structure requirements training',
  desc:'Investigate a fictional program. Interview the team, turn ambiguous requirements into a work breakdown structure, and defend your estimate when the scope changes.',
  prompt:'Start The Island Lifeline. Find one vague requirement and follow it to a source that changes what you would price.',
  url:'/Scope-Creep/', download:'/Scope-Creep/index.html', art:'scope',caption:'Requirement → Evidence → Estimate'},
 {id:'case',n:'03',name:'CASE',short:'CASE',type:'Cost Analysis & Simulation Engine',row:'Work Breakdown and Cost Risk',groups:['estimate','risk'],tags:'Monte Carlo WBS budget simulation work breakdown structure',
  desc:'Build a work breakdown structure, enter cost lines, assign uncertainty, and explore the resulting distribution of total cost.',
  prompt:'Build a two-line example. Keep the point estimate fixed, widen one line’s uncertainty, and compare the upper percentiles.',
  url:'/Cost_Analysis_Simulation_Engine.html',art:'case',caption:'Cost Lines Roll Up to the Estimate'},
 {id:'care',n:'04',name:'CARE',short:'CARE',type:'Cost Analysis Regression Engine',row:'Regression and Model Fit',groups:['model','estimate'],tags:'CER regression OLS MUPE ZMPE prediction intervals fit residuals validation',
  desc:'Fit and compare cost estimating relationships in the browser. Scan candidate models by fit statistics and inspect coefficients and interval bands where available.',
  prompt:'Use sample data to compare a linear fit with a curved fit. Then hold back a few observations and see which model predicts them better.',
  url:'/CARE_Cost_Analysis_Regression_Engine.html',art:'care',caption:'A Better Fit Needs a Forecast Check'},
 {id:'bias-sandbox',n:'05',name:'AI Bias Sandbox',short:'AI Bias Sandbox',type:'Rules-Based Review Demo',row:'Bias and Review Controls',groups:['review','teach'],tags:'bias risks AI control governance evidence peer review',
  desc:'Change assumptions and review controls to see which bias risks warrant a closer look. The scores prompt discussion; they do not measure actual bias.',
  prompt:'Compare the same AI drafting task with and without independent review and source checks. Which exposure remains after you add those controls?',
  url:'/AI_Bias_Sandbox.html',source:['Read the Companion Paper','https://www.iceaaonline.com/wp-content/uploads/2026/06/AI01-paper-Casey-Counting-The-Cost-Of-Bias.pdf#page=32'],art:'bias',caption:'Illustrative Bias Risk Profile'},
 {id:'galton',n:'06',name:'Galton Board Distribution Lab',short:'Galton Board Lab',type:'Monte Carlo Teaching Lab',row:'Sampling and S-Curves',groups:['risk','teach'],tags:'beads probability distribution Monte Carlo Latin Hypercube quantile PDF CDF',
  desc:'Follow simulated samples into a distribution and then into an S-curve. Switch distributions and sampling methods to see what moves.',
  prompt:'Run a small sample and then a larger one from the same distribution. Watch how the shape and percentiles settle.',
  url:'/Galton_Board_Distribution_Lab.html',source:['View the ICEAA Session','https://www.iceaaonline.com/nfk26sessions/#:~:text=The%20Shape%20of%20Risk'],art:'galton',caption:'Repeated Samples Build a Distribution'},
 {id:'kmeans',n:'07',name:'K-Means Clustering Lab',short:'K-Means Clustering Lab',type:'Interactive Modeling Lab',row:'Data Structure and Segmentation',groups:['model','teach'],tags:'K-means++ elbow silhouette cluster unsupervised ML analytics normalization',
  desc:'Place or import sample points, step through clustering, and compare ways to choose the number of clusters.',
  prompt:'Pick a preset with two distinct groups. Try two versus three clusters and compare the silhouette and the actual assignments.',
  url:'/KMeans_Clustering_Lab.html',art:'kmeans',caption:'A Clustering Result Depends on k'}
];
const modes=[['all','All Projects'],['estimate','Build an Estimate'],['risk','Explore Risk'],['model','Compare Models'],['review','Check Assumptions'],['teach','Teach a Concept']];
const aliases={'ai_bias_sandbox':'bias-sandbox','galton_lab':'galton','k-means':'kmeans'};
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const byId=id=>document.getElementById(id);
const create=(tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!=null)e.textContent=value;return e};
const renderBtns=byId('filters'), index=byId('index-items'), dossier=byId('dossier'), q=byId('query'), live=byId('announce');
let mode='all',active=projects[0], visible=[];
function button(text,className,callback){
 const b=create('button',className,text);b.type='button';b.addEventListener('click',callback);return b
}
function jump(id){return '#project-'+id}
function fromHash(){
 const id=location.hash.replace(/^#project-/,'').replace(/^#/,'');return projects.find(p=>p.id===(aliases[id]||id))
}
function href(p){
 const a=new URL(location.pathname,location.origin);a.hash=jump(p.id);return a.href
}
function external(label,url,cls){
 const a=create('a',cls,label);a.href=url;return a
}
const mint='#9fecca',gold='#ecc487',blue='#b0cbf0',grid='#4a6978',fg='#c8dddf';
const line=(x1,y1,x2,y2,c=grid,w=1)=>'<path d="M'+x1+' '+y1+'L'+x2+' '+y2+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round"/>';
const point=(x,y,c=mint,r=3)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
const path=(d,c=mint,w=2)=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const box=(x,y,w,h,c=grid)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="2" fill="'+c+'"/>';
function chart(kind){
 let s='';
 for(let y=16;y<150;y+=25)s+=line(16,y,260,y,grid,.45);
 for(let x=16;x<270;x+=24)s+=line(x,16,x,141,grid,.45);
 if(kind==='risk'){
  s+=box(155,18,102,66,'#24484b')+line(155,19,155,137,fg)+line(19,84,257,84,fg);
  const pts=[[38,122],[62,107],[77,115],[86,78],[98,91],[112,109],[125,65],[140,84],[150,55],[156,94],[164,48],[171,79],[184,59],[190,86],[201,51],[217,38],[236,47],[243,23]];
  for(const [x,y] of pts)s+=point(x,y,x>155&&y<84?mint:gold,3.4)
 }else if(kind==='scope'){
  const pts=[[34,76],[81,76],[132,43],[132,111],[182,43],[182,111],[233,76]];
  for(const [a,b] of [[0,1],[1,2],[1,3],[2,4],[3,5],[4,6],[5,6]])s+=line(...pts[a],...pts[b],a===3||a===5?grid:mint,2.2);
  for(let i=0;i<pts.length;i++)s+=point(...pts[i],i===6?gold:i===3||i===5?blue:mint,i===6?8:5)
 }else if(kind==='case'){
  s+=line(46,83,92,83,mint,2)+path('M92 83H125V45H172 M125 83H172 M125 83V121H172',blue,2);
  for(const [x,y,w,c] of [[31,70,62,mint],[170,35,58,blue],[170,73,77,gold],[170,111,45,mint]])s+=box(x,y,w,19,c)
 }else if(kind==='care'){
  s+=line(29,130,247,130,fg)+line(29,20,29,130,fg);
  s+=path('M35 119C87 107 143 80 183 62S225 41 246 35',mint,2.8)+path('M35 123Q127 97 165 73T246 21',gold,1.6);
  for(const [x,y] of [[43,113],[67,106],[82,103],[103,96],[131,86],[146,92],[161,70],[192,50],[221,44],[241,51]])s+=point(x,y,blue,3)
 }else if(kind==='bias'){
  const points=(radii)=>radii.map((r,i)=>{const t=i*Math.PI/3-Math.PI/2;return [138+Math.cos(t)*r,80+Math.sin(t)*r]});
  for(const r of [21,39,57])s+=path('M'+points(Array(6).fill(r)).map(v=>v.join(' ')).join('L')+'Z',fg,.7);
  for(const [x,y] of points(Array(6).fill(57)))s+=line(138,80,x,y,grid);
  for(const [rs,c] of [[[55,41,51,25,48,42],gold],[[41,24,39,17,22,28],mint]]){
   const p=points(rs);s+=path('M'+p.map(v=>v.join(' ')).join('L')+'Z',c,1.8);for(const v of p)s+=point(...v,c,2.7)
  }
 }else if(kind==='galton'){
  for(let y=0;y<5;y++)for(let i=0;i<=y;i++)s+=point(137+(i-y/2)*21,20+y*14,fg,2.2);
  s+=path('M137 10L127 32 137 48 148 62 137 76 137 101',mint,2);
  [5,10,22,29,18,8,5].forEach((h,i)=>{s+=box(68+i*20,133-h,14,h,i===3?gold:mint)});
 }else{
  const clusters=[[[47,41],[59,25],[66,42],[75,48],[54,60],[84,31]],[[126,96],[141,83],[145,114],[160,101],[169,120],[133,124]],[[182,47],[186,25],[200,39],[210,57],[218,31],[227,46]]];
  clusters.forEach((c,i)=>{const co=[mint,gold,blue][i];for(const xy of c)s+=point(...xy,co,3.8);const x=[66,148,204][i],y=[42,106,42][i];s+=line(x-5,y,x+5,y,co,1.6)+line(x,y-5,x,y+5,co,1.6)});
 }
 return '<svg viewBox="0 0 276 154" aria-hidden="true">'+s+'</svg>'
}
function focusNoScroll(el){el?.focus({preventScroll:true})}
function activate(p,{update=true,details=false}={}){
 active=p;
 if(update&&location.hash!==jump(p.id))history.pushState(null,'',jump(p.id));
 paintRows();paintDossier();
 if(details){try{dossier.focus({preventScroll:true});dossier.scrollIntoView({block:'start'})}catch{dossier.focus()}}
 if(update)live.textContent='Selected '+p.name
}
function paintRows(){
 const fragment=document.createDocumentFragment();
 visible.forEach((p)=>{
  const b=button('', 'project-row', ()=>{
   const narrow=matchMedia('(max-width:690px)').matches;
   activate(p,{details:narrow});
   if(!narrow)focusNoScroll(index.querySelector('[data-id="'+p.id+'"]'));
  });
  b.dataset.id=p.id;b.setAttribute('aria-pressed',String(active?.id===p.id));
  const names=create('span');names.append(create('strong','',p.short),create('small','',p.row));
  b.append(create('span','project-code',p.n),names,create('span','signal'));
  fragment.append(b)
 });
 index.replaceChildren(fragment)
}
function paintDossier(){
 dossier.classList.remove('arrive');
 if(!active){
  const content=create('div','empty');
  content.append(create('h3','detail-title','No Matching Projects'),create('p','','Try “risk,” “regression,” or clear the filters to see the full workbench.'),button('Clear Filters','button ghost',()=>{q.value='';mode='all';sync();q.focus()}));
  dossier.replaceChildren(content);return
 }
 const p=active;
 const head=create('div','detail-front'), introduction=create('div'), fig=create('figure','detail-plot');
 introduction.append(create('p','detail-kicker',p.type),create('h3','detail-title',p.name),create('p','detail-desc',p.desc));
 fig.innerHTML=chart(p.art);fig.append(create('figcaption','',p.caption));head.append(introduction,fig);
 const step=create('div','try');step.append(create('p','try-label','Try This First'),create('p','',p.prompt));
 const actions=create('div','detail-links'), copyFeedback=create('span','copy-hint');copyFeedback.setAttribute('role','status');
 const launch=external('Open '+p.short,p.url,'button launch');
 const copy=button('Copy Project Link','button ghost',async()=>{
  try{await navigator.clipboard.writeText(href(p));copyFeedback.textContent='Link Copied'}
  catch{
   let field=dossier.querySelector('.share-fallback');
   if(!field){field=create('input','share-fallback');field.readOnly=true;field.value=href(p);field.setAttribute('aria-label','Project link');dossier.append(field)}
   field.focus();field.select();copyFeedback.textContent='Copy the Selected Link'
  }
 });
 actions.append(launch,copy);
 if(p.download){const a=external('Download HTML',p.download,'inline-link');a.download='Scope-Creep.html';actions.append(a)}
 if(p.source)actions.append(external(...p.source,'inline-link'));
 actions.append(copyFeedback);
 dossier.replaceChildren(head,step,actions);
 requestAnimationFrame(()=>dossier.classList.add('arrive'));
}
function sync(){
 const tokens=q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
 visible=projects.filter(p=>(mode==='all'||p.groups.includes(mode))&&tokens.every(word=>[p.name,p.type,p.row,p.tags].join(' ').toLowerCase().includes(word)));
 if(!visible.includes(active))active=visible[0]||null;
 for(const b of $$('.filter',renderBtns))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
 byId('project-count').textContent=visible.length+' / '+projects.length;
 paintRows();paintDossier();
}
function restore(){
 const requested=fromHash();
 if(requested){
  const changed=requested!==active;mode='all';q.value='';active=requested;sync();
  if(changed&&location.hash.startsWith('#project-'))byId('tools').scrollIntoView()
 }else if(!location.hash){mode='all';q.value='';active=projects[0];sync()}
}
for(const [key,label] of modes){
 const b=button(label,'filter',()=>{mode=key;sync()});b.dataset.mode=key;renderBtns.append(b)
}
q.addEventListener('input',sync);
index.addEventListener('keydown',e=>{
 const keys=['ArrowUp','ArrowDown','Home','End'];
 if(!keys.includes(e.key)||!e.target.matches('.project-row'))return;
 const rows=$$('.project-row',index),curr=rows.indexOf(e.target);
 const target=e.key==='Home'?0:e.key==='End'?rows.length-1:Math.max(0,Math.min(curr+(e.key==='ArrowUp'?-1:1),rows.length-1));
 e.preventDefault();rows[target]?.focus()
});
const selected=fromHash();
if(selected)active=selected;
sync();
byId('explorer').hidden=false;
if(selected)requestAnimationFrame(()=>byId('tools').scrollIntoView());
window.addEventListener('popstate',restore);
window.addEventListener('hashchange',restore);
})();
