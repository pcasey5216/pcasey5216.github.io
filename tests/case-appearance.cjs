// Exercise all main workspaces and editing surfaces against the sealed offline entry.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const file=process.env.CASE_URL||pathToFileURL(path.resolve(__dirname,'../Cost_Analysis_Simulation_Engine.html')).href;
const axe=fs.readFileSync(require.resolve("axe-core/axe.min.js"),"utf8");
const failures=[];
async function checkBrowser(browser,mode,width){
  const p=await browser.newPage({viewport:{width,height:width>900?900:790},offline:file.startsWith('file:'),reducedMotion:'reduce',colorScheme:'light'});
  p.on('pageerror',e=>failures.push([mode,width,e.message]));
  p.on('console',e=>{if(e.type()==='error') failures.push([mode,width,e.text().slice(0,180)])});
  p.setDefaultTimeout(9000);
  const click=async selector=>p.locator(selector).first().click();
  const esc=async()=>p.keyboard.press('Escape');
  const wait=async selector=>p.locator(selector).first().waitFor({state:'visible'});
  const check=async (name,selector='body')=>{
    const box=p.locator(selector).first();
    await box.waitFor({state:'visible'});
    await p.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    const [geometry,issues]=await Promise.all([
      box.evaluate(el=>{
        const stage=document.documentElement.clientWidth;
        const r=el.getBoundingClientRect();
        const layer=el.matches('dialog,.modal');
        const overflow=stage<document.documentElement.scrollWidth-1 || (layer && (r.left< -1||r.right>stage+1||r.top< -1||r.bottom>innerHeight+1));
        const bg=getComputedStyle(el).backgroundColor;
        const paper=getComputedStyle(document.body).getPropertyValue('--paper').trim();
        const tmp=document.createElement("span");tmp.style.color=paper;document.body.appendChild(tmp);
        const expected=getComputedStyle(tmp).color;tmp.remove();
        const actions=Array.from(el.querySelectorAll('.modalFooter button,.modalHeader button')).filter(n=>n.checkVisibility()).filter(n=>{
          const r=n.getBoundingClientRect();return r.x< -1||r.right>stage+1||r.bottom>innerHeight+1||r.top< -1;
        }).map(n=>n.id);
        const body=el.querySelector('.modalBody');
        return {overflow,actions,wrongPanel:layer&&bg!==expected?bg:null,extra:layer&&body?Math.max(0,body.scrollWidth-body.clientWidth):0};
      }),
      process.env.CASE_SKIP_AXE ? [] : p.evaluate(async()=> (await axe.run(document,{
        runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]},resultTypes:['violations']
      })).violations.map(v=>[v.id,v.nodes.slice(0,4).map(n=>n.target.join(' ')),v.nodes[0].failureSummary?.slice(0,180)]))
    ]);
    if(issues.length||geometry.overflow||geometry.actions.length||geometry.wrongPanel||geometry.extra>1){
      const failure={mode,width,name,geometry,issues};
      failures.push(failure);console.log('CHECK',JSON.stringify(failure));
    }
    if(process.env.CASE_CAPTURES)await p.screenshot({path:path.join(process.env.CASE_CAPTURES,mode+'-'+width+'-'+name+'.png')});
    console.log(mode,width,name);
  };
  await p.goto(file);await wait('#desk');
  if(await p.isVisible('#btnWelcomeClose'))await click('#btnWelcomeClose');
  const select=p.locator('#appearance');
  await select.selectOption('system');
  await p.emulateMedia({colorScheme:'dark'});
  await p.waitForSelector('body[data-theme=dark]');
  await p.emulateMedia({colorScheme:'light'});
  await p.waitForSelector('body[data-theme=light]');
  await select.selectOption(mode);
  await p.reload();await wait('#desk');assert.equal(await select.inputValue(),mode);
  await p.evaluate(axe);
  await check('worksheet');
  const tip=p.locator('#linesTable [data-tip=distributionField]');
  await tip.press('Enter');
  await check('distribution-tip','#tooltipPop');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('#tooltipPop').isVisible(),false);
  await tip.press("Enter");await click('#tooltipPop .tipMore');
  await wait('#helpBackdrop');await esc();
  await click('#casePrivacy');await check('privacy','#casePrivacyPanel');await esc();
  await click('#deskScenario');await check('scenario');
  await click('#btnPackExport');await check('package','#pkgExportBackdrop .modal');await click('#btnPkgExportClose');
  await click('#deskScenario');
  await p.locator('#packFile').setInputFiles({name:'example.csv',mimeType:'text/csv',buffer:Buffer.from('Name,WBS,BaseCost\nFictional line,1,100')});
  await check('import','#importBackdrop .modal');await click('#btnImportClose');
  await click('[data-drawer=varsCard]');await check('variables');
  await click('#varsCard [data-act=series]');await check('series','#varSeriesBackdrop .modal');await click('#btnVarSeriesCancel');
  await click('[data-drawer=inflationCard]');await check('indices');
  await click('[data-drawer=wbsLibraryCard]');await check('library');
  await click('#desk-inputs [data-drawer=settingsDesk]');await check('settings');
  if(await p.isVisible('#btnCorrDetails')){await click('#btnCorrDetails');await check('correlation','#corrBackdrop .modal');await click('#btnCorrClose');}
  await click('[data-drawer=riskRegisterCard]');await click('#btnAddRisk');await check('events');await click('[data-drawer=riskRegisterCard]');
  await p.locator('#deskColumns').selectOption('all');
  await click('#linesTbody [data-act=phaseEdit]');await check('phasing','#phBackdrop .modal');await click('#btnPhCancel');
  await click('#linesTbody [data-act=trace]');await check('inspector','#estimateInspector');await esc();
  await click('#linesTbody .rowSelect');await click('#bulkEdit');await check('bulk','#bulkEditBackdrop .modal');await click('#bulkEditCancel');await click('#bulkClearSel');
  await click('#linesTbody [data-act=lineFit]');await check('fit','#lineFit');await click('#fitCancel');
  const prior=await p.evaluate(()=>JSON.stringify(state.lines));
  await click('#linesTbody [data-act=fxedit]');await check('formula','#fxBackdrop .modal');
  const text=p.locator('#fxText');
  assert.match(await p.innerText('#fxPreview'),/1,630,000\.00/);
  assert.equal(await p.locator('#fxVarTbody [data-insert=LINE1]').count(),0);
  await text.fill('LINE1 * 2');
  await p.waitForSelector('#fxSave:disabled');
  assert.match(await p.innerText('#fxPreview'),/circular/i);
  await text.fill('');await text.press('Control+Enter');assert.ok(await p.isVisible('#fxText'));
  await text.fill('12.25');await text.selectText();await click('#fxFnChips [data-fn=ROUND]');
  assert.equal(await text.inputValue(),'ROUND(12.25)');
  await p.waitForSelector('#fxSave:enabled');
  await p.fill('#fxVarSearch','LABOR_RATE');await text.fill('2 * ');await click('#fxVarTbody button');
  assert.equal(await text.inputValue(),'2 * LABOR_RATE');
  await click('#fxCancel');assert.equal(prior,await p.evaluate(()=>JSON.stringify(state.lines)));
  await click('#linesTbody [data-act=fxedit]');await text.fill('LINE2 * 0.5');
  await p.waitForFunction(()=>document.querySelector('#fxPreview').textContent.includes('1,215,000.00'));
  await text.press('Control+Enter');await p.waitForSelector('#fxText',{state:'hidden'});
  await click('#btnUndo');assert.equal(prior,await p.evaluate(()=>JSON.stringify(state.lines)));
  await click('#tab-fiscal');await check('fiscal');
  await click('#btnRun');await p.waitForFunction(()=>diag.lastRunOk===true);
  await click('#tab-charts');await check('charts');
  await click('#runTables > summary');
  await p.locator('#dlMenu > summary').press("ArrowDown");
  assert.equal(await p.evaluate(()=>document.activeElement.id),"btnDlSummary");
  await p.keyboard.press("End");
  assert.equal(await p.evaluate(()=>document.activeElement.id),"btnDlFull");
  await check('downloads');await esc();
  assert.equal(await p.isVisible('#btnDlFull'),false);
  for(const id of ['Summary','FY','Lines','LineResults','Wbs','WbsFy','Full']){
    await click('#dlMenu > summary');
    const [file]=await Promise.all([p.waitForEvent('download'),click('#btnDl'+id)]);
    assert.match(file.suggestedFilename(),/\.csv$/i);assert.ok(fs.statSync(await file.path()).size>60);
  }
  await click('#tab-compare');await check('compare');
  await click('#tab-checks');await check('checks');
  await click('#deskScenario');await click('#btnExampleLoadLcc');await check('example','#exampleBackdrop .modal');
  await click('#btnExampleReviewOpen');await check('review','#reviewBackdrop .modal');await click('#btnReviewClose');
  await p.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CASE_BROWSER||process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    for(const mode of (process.env.CASE_MODES||'light dark').split(' '))for(const width of (process.env.CASE_WIDTHS||'1440 390').split(' ').map(Number))await checkBrowser(browser,mode,width);
    assert.deepEqual(failures,[]);console.log('PASS theme, formula interactions, dialogs and workspace checks',browser.version());
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
