// Reopen a detached review in an isolated profile. The optional folder is the
// local evidence collection. No generated artifact belongs in the public tree.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises'),{pathToFileURL}=require('node:url');
const root=process.argv[2],entry=process.env.CASE_HTML||path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html');
const {load,simulate}=require('./case-replay.cjs');
const errors=[];
async function start(b,file){
  const p=await b.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1500,height:990}});
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  await p.goto(pathToFileURL(path.resolve(file)).href);
  if(await p.isVisible('#btnWelcomeClose'))await p.click('#btnWelcomeClose');
  return p;
}
async function recover(b){
  const p=await start(b,entry);
  const source=stem=>path.resolve(root,'briefing/raven'+stem);
  await p.click('#tab-checks');await p.click('#reviewRun');
  await p.setInputFiles('#caseReview input[type=file]',source('.review.json'));
  await p.getByText(/Review opened/).waitFor();
  await p.click('#reviewBriefing');await p.click('#cbRecover summary');
  await p.setInputFiles('#cbManifestFile',source('.json'));await p.getByText(/Review file loaded/).waitFor();
  await p.click('#cbRestore');
  await p.waitForFunction(()=>document.querySelector('#cbState')?.textContent.includes('Reviewed'));
  await p.setInputFiles('#cbVerifyFile',source('.pptx'));await p.getByText(/Exact byte match/).waitFor();
  await p.setInputFiles('#cbVerifyFile',source('-edited.pptx'));await p.getByText(/File differs/).waitFor();
  await p.keyboard.press('Escape');await p.waitForSelector('#caseBriefDialog',{state:'detached'});
  await p.keyboard.press('Escape');await p.waitForSelector('#caseReview',{state:'detached'});
  await p.click('#tab-compare');await p.click('#coaPanel>summary');
  await p.setInputFiles('#coaFile',path.resolve(root,'CASE-alternatives.json'));
  await p.waitForFunction(()=>document.querySelector('#coaMatrix')?.textContent.includes('212,609,424.38'));
  assert.match(await p.innerText('#coaMatrix'),/224,963,986.18/);
  await p.close();
  console.log('PASS synthetic run review, desktop PowerPoint manifest, edited copy rejected, three-option archive reopened');
}
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    if(root)await recover(b);
    const p=await start(b,entry);
    const pack=await p.evaluate(()=>buildScenarioPackageFromState(state,{name:"Synthetic rollback"}));
    const result=await simulate(p);
    await p.click('#tab-charts');await p.fill('#inBudget','4M');await p.press('#inBudget','Tab');
    await p.click('#chartReview');await p.waitForSelector('#reviewBudget');
    assert.equal(await p.evaluate(()=>parseMoneyInput(document.querySelector('#reviewBudget').value)),4000000);
    assert.equal(await p.isEnabled('#reviewSave'),true);await p.click('#reviewSave');
    await p.getByText(/New decision saved/).waitFor();
    await p.click('#reviewBriefing');await p.waitForFunction(()=>document.querySelector('#cbExport')?.disabled===false);
    assert.match(await p.innerText('#cbPreview'),/4,000,000/);
    await p.close();
    if(root){
      const old=await start(b,path.resolve(root,'baseline.html'));
      await load(old,{name:pack.scenario.name,payload:pack.scenario});
      const after=await simulate(old);
      assert.deepEqual(after.summary,result.summary);assert.equal(after.trialsSHA256,result.trialsSHA256);
      assert.equal(await old.evaluate(()=>typeof caseReview),'undefined');
      console.log('PASS 5.4 rollback using a separate profile and editable backup. Full starter trial digest',after.trialsSHA256);
      await old.close();
    }
    assert.deepEqual(errors,[]);
    console.log('PASS chart budget changed, new decision saved and briefing preview reflects changed amount',b.version());
  }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
