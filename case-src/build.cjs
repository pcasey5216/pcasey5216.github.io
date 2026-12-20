// Keep the portfolio entry self-contained for file://, Pages and the offline self-test.
const fs=require('node:fs'),path=require('node:path');
const entry=path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html');
const raw=fs.readFileSync(entry,'utf8');
let html=raw.replace(/\r\n/g,'\n');
for(const ext of ['css','js']){
  const begin='/* CASE workbench '+ext+' */',end='/* End CASE workbench '+ext+' */';
  const names=['workspace','fiscal','compare','checks','charts','privacy','appearance','sizing','riskinputs','linefit','guidance','verify','review','review-ui','alternatives','briefing','questions'];
  const files=names.map(name=>path.join(__dirname,name+'.'+ext));
  const contents=files.map(file=>fs.readFileSync(file,'utf8').trim()).join('\n\n').replace(/\r\n/g,'\n');
  const block=begin+'\n'+contents+'\n'+end;
  if(html.includes(begin))html=html.slice(0,html.indexOf(begin))+block+html.slice(html.indexOf(end)+end.length);
  else {
    const at=html.indexOf(ext==='css'?'  </style>':'// -------- Init --------');
    if(at<0)throw Error('No injection point for '+ext);
    html=html.slice(0,at)+block+'\n'+html.slice(at);
  }
}
const demo=process.argv.includes('--demo');
if(demo){
  if(process.argv.includes('--check')) throw Error('Use --check on the standard entry only.');
  const {assertDemoPath,demoHtml}=require('./demo.cjs');
  assertDemoPath(process.argv[2]);
  html=demoHtml(html);
}
html=require('./policy.cjs').seal(html,demo);
new Function(html.split('<script>')[1].split('</script>')[0]);
const built=raw.includes('\r\n')?html.replace(/\n/g,'\r\n'):html;
if(process.argv.includes('--check')){
  if(raw!==built)throw Error('Run node case-src/build.cjs to refresh offline entry.');
}else fs.writeFileSync(process.argv[2]||entry,built,{flag:demo?'wx':'w'});
