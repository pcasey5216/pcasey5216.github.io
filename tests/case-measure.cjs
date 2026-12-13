// node tests/case-measure.cjs <output directory> <before|after>
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const [out,stage]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const count=Number(process.env.CASE_TRIALS || 10000);
const entry=pathToFileURL(process.env.CASE_HTML||path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href;
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const results=[], errors=[];
  try{
    for(let i=-1;i<5;i++){
      const p=await b.newPage({offline:true,viewport:{width:1440,height:900},reducedMotion:'reduce'});
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(entry);
      const load=await p.evaluate(()=>performance.getEntriesByType('navigation')[0].loadEventEnd);
      if(await p.locator('#btnWelcomeClose').isVisible()) await p.click('#btnWelcomeClose');
      if(!i){
        for(const [size,width,height] of [['desktop',1440,900],['mobile',390,844]]){
          await p.setViewportSize({width,height}); await p.waitForTimeout(250);
          await p.screenshot({path:path.join(out,stage+'-'+size+'.png')});
        }
        await p.setViewportSize({width:1440,height:900});
        console.log(await p.evaluate(()=>({title:document.title,settings:state.settings,keys:Object.keys(localStorage),
          gates:['5000000','5,000,000','$5,000,000','5M','5,,00'].map(s=>{document.querySelector('#inBudget').value=s;return [s,parseMoneyInput(s),getTourSteps('presenter_demo')[2].waitForState()]})})));
      }
      const row=await p.evaluate(async count=>{
        const n=document.querySelector('#inIterations');
        n.value=String(count); n.dispatchEvent(new Event('change',{bubbles:true}));
        document.querySelector('#inBudget').value='';
        const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        await frame();
        const el=document.querySelector('#linesTbody [data-k="baseCost"]');
        const start=performance.now();
        el.focus({preventScroll:true}); el.value=String(+el.value+1000);
        for(const name of ['input','change'])el.dispatchEvent(new Event(name,{bubbles:true}));
        el.blur();
        const handler=performance.now()-start;
        await frame();
        const paint=performance.now()-start;
        const t=performance.now();
        document.querySelector('#btnRun').click();
        while(!state.lastMeta?.runId && performance.now()-t < 15000)await new Promise(r=>setTimeout(r,5));
        if(!state.lastMeta?.runId)throw Error(document.querySelector('#statusBox').textContent);
        const {ms,seed,iterations,sampling,inputs,outputBasis}=state.lastMeta;
        return {handler,paint,elapsed:performance.now()-t,ms,seed,iterations,sampling,outputBasis,base:inputs.lines.find(l=>l.baseMode==='NUMBER').baseCost,pe:state.lastSummary.pe,mean:state.lastSummary.mean,p80:state.lastSummary.p80};
      },count);
      if(i>=0)results.push({load,...row});
      await p.close();
    }
    const medians=Object.fromEntries(['load','handler','paint','elapsed','ms'].map(k=>[k,results.map(r=>r[k]).sort((a,b)=>a-b)[2]]));
    const report={browser:b.version(),results,medians,errors};
    console.log(JSON.stringify(report));fs.writeFileSync(path.join(out,stage+'.json'),JSON.stringify(report,null,2));
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
