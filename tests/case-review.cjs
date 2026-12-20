const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {load,simulate}=require('./case-replay.cjs');
const entry=pathToFileURL(path.resolve(process.env.CASE_HTML||path.join(__dirname,'../Cost_Analysis_Simulation_Engine.html'))).href;
const output=process.env.CASE_EVIDENCE;
const errors=[];
async function fresh(b){
  const p=await b.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1470,height:980}});
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  await p.goto(entry);
  await welcome(p);return p;
}
async function welcome(p){
  await p.waitForSelector('#desk');
  if(await p.isVisible('#btnWelcomeClose'))await p.click('#btnWelcomeClose');
}
const list=p=>p.evaluate(async()=>(await caseReview.list()).map(r=>r.id));
const open=async p=>{
  await p.click('#tab-checks');await p.focus('#reviewRun');await p.keyboard.press('Enter');await p.waitForSelector('#reviewSelect');
};
const close=async p=>{
  await p.keyboard.press('Escape');await p.waitForSelector('#caseReview',{state:'detached'});
  assert.equal(await p.evaluate(()=>document.activeElement.id),'reviewRun');
};
const file=(p,data)=>p.locator('#caseReview input[type=file]').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(typeof data==='string'?data:JSON.stringify(data))});
async function take(p,name){
  if(output)await p.screenshot({path:path.join(output,name+'.png')});
}
async function axe(p){
  if(!await p.evaluate(()=>!!window.axe))await p.evaluate(await fs.readFile(require.resolve('axe-core/axe.min.js'),'utf8'));
  const issues=await p.evaluate(async()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])]));
  assert.deepEqual(issues,[]);
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const p=await fresh(b);
    await simulate(p);
    assert.equal((await list(p)).length,1);
    const starter=await p.evaluate(async()=>{const a=(await caseReview.list())[0];return caseVerify.check(a.run,a.decision).find(c=>c.path==='summary.pe')});
    assert.equal(starter.status,'missing evidence');
    const c=await p.evaluate(()=>buildReviewPackFromExample().scenarios.find(c=>c.name.endsWith('Baseline')));
    assert.ok(c);await load(p,c);
    await p.evaluate(()=>{document.querySelector("#inBudget").value="200M"});
    const base=await simulate(p);
    const [first]=await list(p);
    await open(p);await p.waitForSelector('#reviewRows button');
    const selected=await p.inputValue('#reviewSelect');
    assert.equal(selected,first);
    await p.focus('#reviewSearch');await p.keyboard.type('FTE_PM');
    await p.keyboard.press('Tab');await p.keyboard.press('Enter');
    assert.match(await p.innerText('#reviewDetail'),/FTE_PM/);
    await take(p,'review-light-1470');
    await axe(p);
    await p.selectOption('#reviewFilter','exceptions');await p.fill('#reviewSearch','');
    assert.doesNotMatch(await p.innerText('#reviewRows'),/\bpass\b/);
    await p.click('#review-decision');await p.fill('#reviewBudget','212609424.37');
    assert.match(await p.innerText('.rv-detail'),/15,999 of 20,000/);
    assert.match(await p.innerText('.rv-detail'),/Below target/);
    await p.fill('#reviewIncrement','0');assert.equal(await p.isDisabled('#reviewSave'),true);
    await p.fill('#reviewIncrement','.01');await p.fill('#reviewScope','Narrative review pending');
    await p.click('#reviewSave');
    await p.getByText(/New decision saved/).waitFor();
    const [next,prior]=await list(p);
    assert.notEqual(next,first);assert.equal(prior,first);
    await p.click('#reviewFloor');assert.match(await p.innerText('.rv-detail'),/16,000 of 20,000/);
    await axe(p);
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#reviewExport')]);
    const text=await fs.readFile(await dl.path(),'utf8'), data=JSON.parse(text);
    assert.equal(data.id,next);assert.equal(data.decision.revisionOf,first);assert.equal(data.decision.coverage.met,false);
    assert.equal(data.trialsHash,base.trialsSHA256);
    if(output)await dl.saveAs(path.join(output,'baseline.review.json'));
    await close(p);
    await p.click('#tab-inputs');await p.selectOption('#appearance','dark');
    await p.locator('#linesTbody input[data-k=name]').first().fill('Revised post-run');
    await p.keyboard.press('Tab');
    await open(p);await p.getByText('Working inputs differ').waitFor();
    assert.equal(await p.inputValue('#reviewSelect'),next);
    assert.doesNotMatch(await p.innerText('#reviewRows'),/Revised post-run/);
    await p.click('#review-decision');await take(p,'decision-dark-1470');
    await p.setViewportSize({width:390,height:844});
    await take(p,'decision-dark-390');await axe(p);
    await p.click('#review-checks');
    await p.locator('#reviewRows button').first().click();
    await take(p,'source-dark-390');
    assert.ok(await p.evaluate(()=>document.querySelector('.rv-content').scrollWidth<=document.querySelector('.rv-content').clientWidth));
    await close(p);await p.selectOption('#appearance','light');
    await open(p);await p.waitForSelector('#reviewRows button');await take(p,'review-light-390');await close(p);
    await p.setViewportSize({width:1470,height:980});
    await p.reload();await welcome(p);assert.equal((await list(p))[0],next);
    await open(p);await p.click('#review-decision');assert.match(await p.innerText('.rv-detail'),/15,999 of 20,000/);await close(p);
    await p.evaluate(async()=>{
      const waiting=run();cancelSimulation(false);await waiting;
      document.querySelector('#inIterations').value='-1';await run();
      if(diag.lastRunOk!==false)throw Error('Invalid run succeeded');
    });
    assert.equal((await list(p))[0],next);
    await p.reload();await welcome(p);
    await p.evaluate(()=>{document.querySelector('#inIterations').value="20000";IDBObjectStore.prototype.put=function(){this.transaction.abort()}});
    await simulate(p);
    const [quota]=await list(p);assert.notEqual(quota,next);
    assert.equal(await p.evaluate(id=>caseReview.temporary(id),quota),true);
    await open(p);await p.waitForSelector('#reviewRows button');assert.match(await p.innerText('.rv-message'),/only in memory/);
    assert.equal(await p.isEnabled('#reviewExport'),true);
    await p.reload();await welcome(p);assert.equal((await list(p))[0],next);
    await p.close();
    const q=await fresh(b);await open(q);
    for(const bad of ['{', {schemaVersion:1}, {...data,schemaVersion:2},{...data,run:{...data.run,summary:{...data.run.summary,pe:0}}},
      {...data,run:{...data.run,lines:[...data.run.lines,data.run.lines[0]]}},{...data,decision:{...data.decision,budget:1}}]){
      await file(q,bad);await q.waitForFunction(()=>document.querySelector('.rv-message').classList.contains('rv-alert'));
      assert.deepEqual(await list(q),[]);await q.evaluate(()=>document.querySelector('.rv-message').classList.remove('rv-alert'));
    }
    await file(q,text);await q.getByText(/Review opened/).waitFor();
    assert.equal(await q.evaluate(()=>caseReview.status()),"","A previous invalid file should not warn after recovery");
    assert.deepEqual(await list(q),[next]);await q.click('#review-decision');
    assert.match(await q.innerText('.rv-detail'),/15,999 of 20,000/);
    await q.click('#review-evidence');await axe(q);
    await q.once('dialog',d=>d.accept());await q.click('#reviewRemove');
    await q.getByText('No review selected').waitFor();assert.deepEqual(await list(q),[]);
    assert.deepEqual(errors,[]);
    console.log('PASS historical sources, keyboard and focus, light/dark desktop/phone, axe, decision revisions, cent floor, cancelled and failed run, quota, recovery, malformed and modified evidence, offline Chrome',b.version());
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
