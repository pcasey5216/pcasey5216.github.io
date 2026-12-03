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
let mode='all',active=projects[0],visible=[],shown;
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
 for(const row of index.children)row.setAttribute('aria-pressed',String(row.dataset.id===p.id));
 paintDossier();
 if(details){try{dossier.focus({preventScroll:true});dossier.scrollIntoView({block:'start'})}catch{dossier.focus()}}
 if(update)live.textContent='Selected '+p.name
}
function paintRows(){
 const fragment=document.createDocumentFragment();
 visible.forEach((p)=>{
  const b=button('', 'project-row', ()=>{
   const narrow=matchMedia('(max-width:690px)').matches;
   activate(p,{details:narrow});
   if(!narrow)focusNoScroll(b);
  });
  b.dataset.id=p.id;b.setAttribute('aria-controls','dossier');b.setAttribute('aria-pressed',String(active?.id===p.id));
  const names=create('span');names.append(create('strong','',p.short),create('small','',p.row));
  b.append(create('span','project-code',p.n),names,create('span','signal'));
  fragment.append(b)
 });
 index.replaceChildren(fragment)
}
function paintDossier(){
 if(shown===active)return;
 const moved=shown!==undefined;
 shown=active;
 delete dossier.dataset.entry;
 if(!active){
  const content=create('div','empty');
  content.append(create('h3','detail-title','No Matching Projects'),create('p','','Try “risk,” “regression,” or clear the filters to see the full workbench.'),button('Clear Filters','button ghost',()=>{q.value='';mode='all';sync();q.focus()}));
  dossier.replaceChildren(content);return
 }
 const p=active;
 const head=create('div','detail-front'), introduction=create('div'), fig=create('figure','detail-plot');
 const tab=create('p','detail-kicker');
 const file=create('span','file-number',p.n);file.setAttribute('aria-hidden','true');
 tab.append(file,document.createTextNode(p.type));
 introduction.append(tab,create('h3','detail-title',p.name),create('p','detail-desc',p.desc));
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
 if(moved)dossier.dataset.entry='true';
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

// Frozen teaching case generated by the Cost Risk Lab baseline model (seed 20260424).
(() => {
const cases=[{"cost":52,"time":14,"hit":9209},{"cost":54,"time":14,"hit":9355},{"cost":52,"time":14.5,"hit":9940}], samples=[[48.924053,15.357167],[47.938058,14.827618],[47.109275,12.248574],[44.12635,12.771306],[44.033997,13.924644],[47.738638,12.442083],[44.506971,13.723359],[43.458576,12.650304],[42.949552,11.889143],[42.996404,13.678191],[49.826803,14.843197],[45.381701,12.458716],[45.327711,13.293115],[43.819079,11.285705],[42.203113,12.997419],[42.191997,13.520815],[47.645319,14.12776],[42.075758,13.264903],[39.23799,11.853249],[44.123029,12.131775],[48.432399,15.013639],[45.4124,12.303318],[46.744064,13.652446],[51.852596,13.776153],[44.391779,12.994978],[45.665073,12.849365],[42.940969,12.852793],[48.509402,14.787587],[47.582495,11.967226],[49.848427,16.051771],[51.608386,14.473009],[44.006556,11.117173],[40.522442,11.244532],[43.478426,12.006601],[47.269954,13.009367],[42.245741,12.629625],[51.880842,13.7893],[50.977086,13.425515],[42.20676,12.958916],[52.937717,15.424464],[41.416225,12.725817],[44.347418,13.799837],[50.061336,13.509981],[47.867034,14.093226],[49.397813,12.971716],[40.130003,11.840194],[46.465253,13.781753],[49.413258,12.553448],[49.378419,13.735239],[42.530053,12.806599],[44.006214,13.208163],[43.168916,14.560365],[57.342772,15.206204],[43.595073,13.560801],[44.486094,13.683717],[45.884382,13.307588],[43.028343,12.337312],[56.33785,15.519807],[40.632106,13.079907],[51.848609,14.898537],[54.328715,13.896125],[50.896527,14.544387],[41.141759,12.70625],[44.802037,12.360365],[51.958561,14.861932],[48.406884,12.03329],[43.867658,14.011567],[49.128519,11.335388],[47.5185,12.14701],[55.731404,13.768854],[44.642715,13.618677],[45.232712,11.462857],[40.752511,12.537398],[54.370613,13.944432],[46.472349,12.998542],[44.342989,12.391019],[44.70165,13.20647],[49.730839,13.931552],[47.605323,12.255604],[43.03609,11.243076],[41.143713,12.966512],[43.172074,12.01721],[52.644916,13.496691],[41.465617,11.896508],[44.881592,11.931619],[50.374489,16.056796],[50.541388,14.892064],[41.405213,11.901623],[44.13527,13.220462],[42.432309,12.038878],[46.840927,12.499834],[55.600807,14.850619],[42.657853,12.621372],[51.366308,14.479982],[47.192047,13.695248],[45.543675,11.841542],[50.750934,14.573058],[45.557449,11.799207],[44.702822,13.376827],[45.299151,14.01569],[44.418316,13.009391],[55.303133,15.143312],[41.822196,14.1646],[45.331442,12.441214],[45.837753,13.188467],[53.32794,14.599696],[44.558145,12.63543],[52.275447,13.944591],[45.839099,13.627105],[56.705717,13.613596],[43.651354,12.522335],[42.322808,12.894646],[49.045409,12.453885],[50.372867,14.318521],[56.144288,16.086447],[53.343553,13.453705],[45.463754,13.57271],[43.754912,11.865029],[54.352891,15.417338],[46.477983,11.422893],[45.87405,13.623144],[41.98673,13.480692],[45.681719,11.551216],[41.950345,13.625349],[45.175845,13.080413],[47.321722,12.929195],[47.61291,12.324965],[49.726751,13.016049],[44.235958,11.927432],[41.280839,11.540577],[56.067397,15.163711],[43.111961,12.228238],[43.480492,13.045655],[51.866494,14.13187],[39.671109,11.964901],[44.102522,12.718932],[41.174848,13.195098],[46.069256,13.890024],[47.302582,13.627227],[45.136813,12.082187],[49.268108,12.535143],[42.055604,12.562345],[47.802838,13.51131],[39.223206,12.303151],[52.593568,15.843284],[52.655329,13.915468],[41.345049,11.614358],[56.115403,14.599167],[46.653493,12.778229],[42.657914,12.971418],[45.542136,13.58413],[57.546752,14.558432],[45.697205,12.260183],[47.719575,15.062442],[44.035209,11.583375],[46.885956,11.666385],[53.470048,13.708229],[54.393715,13.918166],[49.387469,16.209559],[46.447065,12.427776],[43.311718,12.933857],[46.416455,12.321308],[52.262924,15.163418],[46.745022,12.990837],[44.385516,12.791634],[41.504308,12.079912],[43.149423,11.562951],[42.478896,12.520587],[54.976245,14.014568],[41.989394,12.408685],[48.895972,11.801911],[43.230069,12.724819],[41.76819,11.947716],[47.195091,13.770345],[51.72658,14.869301],[52.77021,14.656069],[46.130345,12.65377],[42.973448,12.616191],[46.171419,12.963688],[53.271059,14.022852]];
const controls=document.getElementById('feature-controls');
const plot=document.getElementById('feature-plot');
if(!controls||!plot) return;
const points=document.getElementById('feature-points');
const cap=document.getElementById('cap-lines');
const area=document.getElementById('qualifying-area');
const value=document.getElementById('trial-value'),target=document.getElementById('trial-target'),detail=document.getElementById('trial-detail');
const buttons=[...controls.querySelectorAll('button[data-trial]')];
const toX=cost=>50+(cost-36)*440/25;
const toY=time=>12+(time-10)*143/8;
const svg='http://www.w3.org/2000/svg';
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const newKey=document.getElementById('new-trials-key');
const dots=samples.map(([cost,time])=>{
  const c=document.createElementNS(svg,'circle');
  c.setAttribute('cx',toX(cost).toFixed(2));c.setAttribute('cy',toY(time).toFixed(2));
  points.append(c);
  return {c,cost,time,baseline:cost<=cases[0].cost&&time<=cases[0].time,state:-1};
});
let shownCost=cases[0].cost,shownTime=cases[0].time,activeCase=-1,frame=0;
function draw(cost,time) {
  shownCost=cost;shownTime=time;
  const x=toX(cost),y=toY(time);
  cap.setAttribute('d','M'+x+' 12V155 M50 '+y+'H490');
  area.setAttribute('width',String(x-50));area.setAttribute('height',String(y-12));
  for(const dot of dots){
    const state=dot.cost<=cost&&dot.time<=time?(dot.baseline?1:2):0;
    if(state===dot.state)continue;
    dot.state=state;dot.c.dataset.state=state;
  }
}
function paint(i) {
  if(i===activeCase)return;
  const animate=activeCase!==-1&&!motion.matches;
  activeCase=i;
  const {cost,time,hit}=cases[i];
  cancelAnimationFrame(frame);frame=0;
  if(animate){
    const start=performance.now(),fromCost=shownCost,fromTime=shownTime;
    const cornerCost=Math.min(fromCost,cost),cornerTime=Math.min(fromTime,time);
    const twoSteps=(fromCost>cornerCost||fromTime>cornerTime)&&(cost>cornerCost||time>cornerTime);
    const duration=twoSteps?1150:875;
    const step=now=>{
      const t=Math.min(1,(now-start)/duration);
      if(t===1){draw(cost,time);frame=0;return}
      // When a budget increase is swapped for more time, tighten first.
      // A frame should never briefly show trials unlocked by both concessions.
      const opening=twoSteps&&t>=.46;
      const part=twoSteps?(opening?(t-.46)/.54:t/.46):t;
      const ease=1-Math.pow(1-part,3);
      const a=opening?cornerCost:fromCost,b=opening?cornerTime:fromTime;
      const x=twoSteps&&!opening?cornerCost:cost,y=twoSteps&&!opening?cornerTime:time;
      draw(a+(x-a)*ease,b+(y-b)*ease);
      frame=requestAnimationFrame(step);
    };
    frame=requestAnimationFrame(step);
  }else draw(cost,time);
  newKey.hidden=i===0;
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
  value.textContent=(hit/120).toFixed(1)+'%';
  target.textContent=hit>=9600?'Meets 80% Target':'Below 80% Target';
  target.dataset.met=String(hit>=9600);
  document.getElementById('cap-cost-note').textContent='$'+cost+'M budget';
  document.getElementById('cap-time-note').textContent=time+'-month deadline';
  const limits=document.createElement('strong');
  limits.textContent='$'+cost+'M · '+time+' months';
  const delta=hit-cases[0].hit;
  const lesson=['','More money alone misses the target.','More time reaches the target without raising the budget.'];
  detail.replaceChildren(limits,document.createElement('br'),hit.toLocaleString('en-US')+' of 12,000 meet both limits. ');
  if(delta){
    const change=document.createElement('strong');change.className='case-gain';
    change.textContent='+'+delta.toLocaleString('en-US')+' vs. starting case.';
    detail.append(change,' '+lesson[i]);
  }else detail.append(lesson[i]);
}
motion.addEventListener('change',()=>{
  if(!motion.matches||!frame)return;
  cancelAnimationFrame(frame);frame=0;
  draw(cases[activeCase].cost,cases[activeCase].time);
});
buttons.forEach((b,i)=>b.addEventListener('click',()=>paint(i)));
paint(0);
controls.hidden=false;
plot.closest('figure').hidden=false;

// Tilt only the data plane. Controls, readouts, and labels outside it stay still.
const stage=document.getElementById('plot-stage'),toggle=document.getElementById('plot-tilt');
if(stage&&toggle){
  let observed,used=false;
  function stopIntro(){
    used=true;
    observed?.disconnect();
    stage.classList.remove('plot-intro');
  }
  function intro(){
    if(used||motion.matches)return;
    used=true;
    observed?.disconnect();
    stage.classList.add('plot-intro');
  }
  if(!motion.matches){
    if('IntersectionObserver' in window){
      observed=new IntersectionObserver(entries=>{
        if(entries.some(entry=>entry.intersectionRatio>=.62))intro();
      },{threshold:.62});
      observed.observe(stage);
    }else intro();
  }
  toggle.addEventListener('click',()=>{
    stopIntro();
    const next=toggle.getAttribute('aria-pressed')!=='true';
    toggle.setAttribute('aria-pressed',String(next));
    stage.classList.toggle('plot-angled',next);
    document.getElementById('plot-inspect').hidden=!next;
  });
  stage.addEventListener('animationend',e=>{
    if(e.animationName==='deck-arrival')stage.classList.remove('plot-intro');
  });
  motion.addEventListener('change',()=>{if(motion.matches)stopIntro()});
  controls.addEventListener('click',e=>{if(e.target.closest('button[data-trial]'))stopIntro()});
  toggle.hidden=false;
}

})();

(() => {
 const by=id=>document.getElementById(id);
 const display=by('display-case');if(!display)return;
 const rail=by('ex-selector'),buttons=[...rail.querySelectorAll('[data-ex-choice]')];
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const panels=Object.fromEntries(buttons.map(b=>[b.dataset.exChoice,by(b.getAttribute('aria-controls'))]));
 let current='risk';
 function choose(next){
   if(current===next)return;
   if(current==='beads'&&frame){finishBatch();}
   panels[current].classList.remove('ex-enter');
   current=next;
   display.dataset.exhibit=next;
   for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.exChoice===next));
   for(const [key,panel] of Object.entries(panels))panel.hidden=key!==next;
   panels[next].classList.add('ex-enter');
 }
 for(const b of buttons)b.addEventListener('click',()=>choose(b.dataset.exChoice));
 const interview=by('ex-interview'),evidence=by('ex-scope-art');
 interview.addEventListener('click',()=>{
   const next=evidence.dataset.unlocked!=='true';
   evidence.dataset.unlocked=String(next);
   interview.textContent=next?'Reset the Interview':'Interview the Site Lead';
   by('ex-scope-status').textContent=next?'“We have to reinforce the floor and run power first.” Site preparation is now in scope.':'The estimate currently covers equipment and installation.';
 });
 const board=by('ex-bead-board'),drop=by('ex-drop'),reset=by('ex-reset'),label=by('ex-bead-status');
 const NS='http://www.w3.org/2000/svg',counts=new Array(9).fill(0);
 let frame=0;
 function svg(tag,attrs,root=board){
   const e=document.createElementNS(NS,tag);
   for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
   root.append(e);return e;
 }
 const rowY=i=>23+i*17,x=(row,right)=>225+34*(right-row/2);
 for(let row=0;row<8;row++)for(let right=0;right<=row;right++)svg('circle',{cx:x(row,right),cy:rowY(row),r:2.9,class:'socket'});
 const bins=[],expected=[1,8,28,56,70,56,28,8,1],baseline=276,scale=120,countsText=by('ex-bead-counts');
 for(const value of [0,25,50,75,100]){
   const y=baseline-scale*value/100;
   svg('path',{d:'M70 '+y+'H372',class:'bead-grid'});
   svg('text',{x:66,y:y+4,'text-anchor':'end',class:'bead-tick'}).textContent=value+'%';
 }
 for(let i=0;i<9;i++){
   const cx=x(8,i),left=cx-10,right=cx+10,dx=7,dz=5;
   const g=svg('g',{'class':'bead-bin'},board);
   svg('path',{d:'M'+left+' '+baseline+'h20l7 -5h-20z',class:'bead-floor'},g);
   const front=svg('path',{class:'bead-front'},g),side=svg('path',{class:'bead-side'},g),top=svg('path',{class:'bead-top'},g);
   const ey=baseline-scale*expected[i]/256;
   svg('path',{d:'M'+(left-3)+' '+ey+'h26',class:'bead-expected'},g);
   const n=svg('text',{x:cx,y:294,'text-anchor':'middle',class:'bead-count'},g);
   const axis=svg('text',{x:cx,y:311,'text-anchor':'middle',class:'bead-axis'},g);axis.textContent=i;
   bins.push({n,front,side,top,left,right,dx,dz});
 }
 const axisLabel=svg('text',{x:25,y:311,class:'bead-axis'});axisLabel.textContent='Rights';
 const air=svg('g',{});
 function draw(){
   const sum=counts.reduce((a,b)=>a+b,0);
   counts.forEach((n,i)=>{
     const {left:l,right:r,dx,dz,front,side,top,n:num}=bins[i],h=sum?n/sum*scale:0,y=baseline-h;
     front.setAttribute('d',n?'M'+l+' '+baseline+'H'+r+'V'+y+'H'+l+'Z':'');
     side.setAttribute('d',n?'M'+r+' '+baseline+'l'+dx+' -'+dz+'V'+(y-dz)+'L'+r+' '+y+'Z':'');
     top.setAttribute('d',n?'M'+l+' '+y+'H'+r+'l'+dx+' -'+dz+'H'+(l+dx)+'Z':'');
     num.textContent=n;
   });
   const mid=counts.slice(3,6).reduce((a,b)=>a+b,0);
   label.textContent=sum?mid+' of '+sum+' ('+Math.round(100*mid/sum)+'%) landed in the middle three bins. Fair-peg model: 71%.':'No beads dropped yet.';
   countsText.textContent=sum?counts.map((n,i)=>i+(i===1?' right turn: ':' right turns: ')+n).join(' · '):'No beads dropped yet.';
 }
 function stop(){
   cancelAnimationFrame(frame);frame=0;air.replaceChildren();drop.removeAttribute('aria-disabled');
 }
 function finishBatch(){
   for(const j of jobs)if(!j.done)counts[j.path[8]]++;
   stop();draw();
 }
 reset.addEventListener('click',()=>{stop();counts.fill(0);draw()});
 const jobs=[];
 drop.addEventListener('click',()=>{
   if(frame)return;
   if(innerWidth<=635){
     const view=board.getBoundingClientRect();
     if(view.bottom>innerHeight-16)board.scrollIntoView({block:'nearest',behavior:'instant'});
   }
   const paths=Array.from({length:12},()=>{const rights=[0];for(let i=0;i<8;i++)rights.push(rights[i]+(Math.random()<.5?0:1));return rights});
   if(motion.matches){for(const path of paths)counts[path[8]]++;draw();return}
   drop.setAttribute('aria-disabled','true');
   label.textContent='12 beads are falling…';
   jobs.splice(0,jobs.length,...paths.map(path=>({path,bead:svg('circle',{cx:225,cy:10,r:5,class:'bead',visibility:'hidden'},air)})));
   const start=performance.now();
   function tick(now){
     for(const [j,job] of jobs.entries()){
       const t=(now-start-j*77)/1340;
       if(t<0||job.done)continue;
       job.bead.removeAttribute('visibility');
       if(t>=1){job.done=true;counts[job.path[8]]++;job.bead.remove();continue}
       const s=t*9,k=Math.floor(s),f=s-k;
       const a=k===0?[225,8]:[x(k-1,job.path[k-1]),rowY(k-1)];
       const b=k===8?[x(8,job.path[8]),261]:[x(k,job.path[k]),rowY(k)];
       job.bead.setAttribute('cx',a[0]+f*(b[0]-a[0]));
       job.bead.setAttribute('cy',a[1]+f*(b[1]-a[1])-Math.sin(Math.PI*f)*5);
     }
     if(jobs.every(j=>j.done)){stop();draw()}else frame=requestAnimationFrame(tick);
   }
   frame=requestAnimationFrame(tick);
 });
 motion.addEventListener('change',()=>{
   if(motion.matches&&frame)finishBatch()
 });
 rail.hidden=false;
 draw();
})();
