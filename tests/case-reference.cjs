// Check the published example through the normal UI. Default to local files served only on loopback.
// Pass --live to repeat the read-only checks on the public Pages entry in a fresh browser profile.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const http=require('node:http');
const entry='Cost_Analysis_Simulation_Engine.html';
const reference='case-reference-example/';
const working=reference+'Working-estimate-example.case.json';
const fiscal=reference+'Fiscal-input-example.case.json';
const equations=reference+'work/independent/cost-equations.case.json';
const contents=[entry,working,fiscal,equations,reference+'Estimate-reconciliation.html',reference+'Example-POST-reports.html'];
const live=process.argv.includes('--live');
const near=(a,b,label)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<.01,label+' · '+a+' vs '+b);

async function run(){
  const files=new Map(await Promise.all(contents.map(async f=>[f,await fs.readFile(path.resolve(__dirname,'..',f))])));
  const server=http.createServer((req,res)=>{
    const name=new URL(req.url,'http://localhost').pathname.slice(1);
    if(!files.has(name))return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html; charset=utf-8':'application/json'}).end(files.get(name));
  });
  if(!live)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=live?'https://pcasey5216.github.io/':'http://127.0.0.1:'+server.address().port+'/';
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const c=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    c.setDefaultTimeout(20000);
    const errors=[];
    c.on('page',page=>{
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error'&&!m.location().url.endsWith('favicon.ico'))errors.push(m.text());});
    });
    const p=await c.newPage();
    const click=s=>p.locator(s).click();
    const estimate=async()=>{
      const id=await p.evaluate(()=>state.lastMeta?.runId);
      await click('#btnRun');
      await p.waitForFunction(id=>diag.lastRunOk && state.lastMeta?.runId!==id,id);
    };
    const openCompanion=async id=>{
      const [tab]=await Promise.all([p.waitForEvent('popup'),click(id)]);
      await tab.waitForLoadState();
      assert.ok(tab.url().startsWith(base+reference));
      return tab;
    };
    const response=await p.goto(base+entry);
    assert.equal(response.status(),200);
    const normalize=text=>text.replaceAll('\r\n','\n');
    assert.ok(normalize(await response.text())===normalize(files.get(entry).toString()),'Served entry differs from checkout');
    console.log(browser.version(),await p.title(),p.url());

    // Existing deep links must reveal their destinations after the change to tabs.
    await click('#tab-checks');
    await click('#desk-developer>summary');
    if(!await p.locator('#healthDetails').evaluate(el=>el.open))await click('#healthDetails>summary');
    await p.locator('#healthList li').filter({hasText:'missing index'}).getByRole('button',{name:'Go',exact:true}).first().click();
    await p.locator('#inflationTablesWrap input:focus').waitFor();
    await click('#btnInflationGoBY');
    await p.locator('#inBaseYearFY:focus').waitFor();
    await click('#deskScenario');
    await click('#btnExampleLoadLcc');
    await click('#btnExampleReviewOpen');
    await click('[data-jump="#chartCdfCard"]');
    assert.equal(await p.locator('#exampleBackdrop:visible,#reviewBackdrop:visible').count(),0);
    await p.locator('#plotKind [data-plot=cdf][aria-pressed=true]').waitFor();
    await estimate();
    await p.fill('#inBudget','200M');
    const demo=await p.evaluate(()=>({n:state.lastMeta.iterations,seed:state.lastMeta.seed,
      basis:state.lastMeta.outputBasis,sampling:state.lastMeta.sampling,p50:state.lastSummary.p50,
      p80:state.lastSummary.p80,count:upperBound(lastResultsFull.totals,readMoneyInput($('#inBudget'))),budget:readMoneyInput($('#inBudget')),display:$('#budgetTitle').textContent}));
    console.log('RAVENSHIELD',demo);
    assert.deepEqual([demo.n,demo.seed,demo.basis,demo.sampling],[20000,24680,'TY','LHS']);
    near(demo.p50,198883809.81,'Funding demo P50');
    near(demo.p80,212609424.37,'Funding demo P80');
    assert.equal(demo.budget,200000000);
    assert.equal(demo.count,10598);
    assert.match(demo.display,/52\.99%/);

    await click('#deskExamples');
    const reports=await openCompanion('#referenceReports');
    const views=await reports.locator('#nav button').evaluateAll(bs=>bs.map(b=>b.dataset.target));
    assert.equal(views.length,7);
    let plots=0;
    for(const view of views){
      await reports.locator('#nav button[data-target="'+view+'"]').click();
      await reports.locator('#view tbody tr').first().waitFor();
      if(await reports.locator('#chart').count()){
        await reports.waitForFunction(()=>{
          const canvas=document.querySelector('#chart');
          return canvas?.width && canvas.height && canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.some(v=>v);
        });
        plots++;
      }
    }
    assert.equal(plots,4);
    console.log('Companion',views.length,'views and',plots,'rendered charts');
    await reports.close();
    const ledger=await openCompanion('#referenceReconciliation');
    assert.equal(await ledger.locator('#detail tr').count(),101);
    const expected=await ledger.evaluate(()=>JSON.parse(document.querySelector('#data').textContent).views[0].rows);
    assert.equal(expected.filter(row=>row.leaf).length,69);
    await ledger.close();

    const verify=async (count,scenario)=>{
      assert.equal(await p.inputValue('#importMode'),'REPLACE');
      const apply=p.locator('#btnImportApply');
      const rect=await apply.boundingBox();
      assert.ok(rect && rect.y>=0 && rect.y+rect.height<=p.viewportSize().height,'Apply must be on screen');
      await apply.click();
      await p.waitForFunction(n=>state.lines.length===n,count);
      await estimate();
      await click('#tab-fiscal');
      const result=await p.evaluate(()=>{
        const profile=fiscalProfile('mean');
        return {pe:state.lastSummary.pe,mean:state.lastSummary.mean,fy:state.lastFy.mean,years:profile.years,
          wbs:profile.groups.wbs.map(g=>[g.key,g.total,g.amounts]),checks:profile.checks};
      });
      assert.deepEqual(result.years,Array.from({length:23},(_,i)=>'FY'+(2024+i)));
      assert.deepEqual(result.fy.slice(-2),[0,0]);
      assert.ok(result.checks.every(c=>c.ok));
      if(count===9){
        near(result.pe,17530270.58,'Seven equation scope');
      }else{
        near(result.pe,889652446,'Program PE');
        near(result.mean,889652446,'Deterministic mean');
        const byKey=new Map(result.wbs.map(([key,total,fy])=>[key,{total,fy}]));
        for(const row of expected){
          const g=byKey.get(row.wbs);
          assert.ok(g,row.wbs);
          near(g.total,row.a*1000,row.wbs);
          assert.equal(row.ay.length,23);
          row.ay.forEach((n,i)=>near(g.fy[i]??0,n*1000,row.wbs+' '+result.years[i]));
        }
      }
      console.log(scenario,count,'model lines',result.pe,result.years.length,'FYs',result.wbs.length,'WBS rows');
    };
    await click('#referencePreview');
    await p.locator('#btnImportApply').waitFor();
    await click('#btnImportClose');
    assert.equal(await p.evaluate(()=>state.lines.length),18);
    await click('#referencePreview');
    await p.locator('#btnImportApply').waitFor();
    await verify(71,'Working estimate');
    for(const [file,width] of [[fiscal,390],[equations,320]]){
      await p.setViewportSize({width,height:844});
      const [chooser]=await Promise.all([p.waitForEvent('filechooser'),click('#btnImport')]);
      const res=await c.request.get(base+file);
      assert.equal(res.status(),200);
      const bytes=await res.body();
      const count=JSON.parse(bytes).scenario.lines.length;
      assert.equal(count,file===fiscal?69:9);
      await chooser.setFiles({name:path.basename(file),mimeType:'application/json',buffer:bytes});
      await p.locator('#btnImportApply').waitFor();
      await verify(count,file);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS reference replay and navigation, 101 totals and 2,323 annual values in each full model, no console errors');
  }finally{
    await browser?.close();
    if(server.listening) server.close();
  }
}
run().catch(e=>{console.error(e.message.slice(0,1500));process.exitCode=1;});
