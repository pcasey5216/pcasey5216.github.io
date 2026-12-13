// End-to-end review against the public entry on an ephemeral loopback port.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const entry='Cost_Analysis_Simulation_Engine.html';
const model={type:'CASE_SCENARIO_PACKAGE',schemaVersion:1,scenario:{
  name:'Integration lot',vars:[],inflationTables:{},wbsTemplateId:'',
  settings:{seed:19,iterations:1000,sampling:'MC',outputBasis:'BY',baseYearFY:2027},
  lines:[{id:'mount',name:'Mounting kit',wbs:'1.2.3',baseCost:100},{id:'fitting',name:'Fittings',wbs:'',baseCost:40}]
    .map(row=>({...row,dist:'DET',baseMode:'NUMBER',appn:'3400',start:'2027-09-30',end:'2027-10-01',phase:'PARTIAL_FISCAL'}))
}};
(async()=>{
  const data=await fs.readFile(path.resolve(__dirname,'..',entry));
  const server=http.createServer((req,res)=>{
    if(req.url!=='/'+entry){res.writeHead(204);res.end();return;}
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(data);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const url='http://127.0.0.1:'+server.address().port+'/'+entry;
    for(const width of [1680,390]){
      const p=await browser.newPage({viewport:{width,height:width===390?844:1000},reducedMotion:'reduce'});
      p.setDefaultTimeout(9000);
      const problems=[];
      p.on('pageerror',e=>problems.push(e.message));
      p.on('console',m=>{if(m.type()==='error')problems.push(m.text());});
      p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url))problems.push(r.url());});
      const click=sel=>p.locator(sel).click();
      const tab=async id=>{
        await click('#tab-'+id);
        assert.equal(await p.locator('[role=tabpanel]:visible').count(),1);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      };
      const load=async input=>{
        const [file]=await Promise.all([p.waitForEvent('filechooser'),click('#btnImport')]);
        await file.setFiles({name:'case.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(input))});
        await p.selectOption('#importMode','REPLACE');
        await click('#btnImportApply');
        await p.locator('#panel-inputs').waitFor({state:'visible'});
      };
      const run=async()=>{
        const before=await p.evaluate(()=>state.lastMeta?.runId);
        await click('#btnRun');
        await p.waitForFunction(id=>diag.lastRunOk && state.lastMeta.runId!==id,before);
        return p.evaluate(()=>state.lastMeta.runId);
      };
      const download=async sel=>{
        const [d]=await Promise.all([p.waitForEvent('download'),click(sel)]);
        return fs.readFile(await d.path(),'utf8');
      };
      await p.goto(url);
      await load(model);
      assert.match(await p.locator('#deskMissing').textContent(),/1 unassigned/);
      await click('#deskMissing');
      await p.waitForFunction(()=>document.querySelectorAll('#linesTbody tr:not([hidden])').length===1);
      await click('#linesSelAll');
      assert.deepEqual(await p.evaluate(()=>state.ui.selectedLineIds),['fitting']);
      await click('#bulkAssignWbs');
      await p.fill('#assignCode','1.2');
      await p.press('#assignCode','Enter');
      assert.equal(await p.evaluate(()=>state.lines[1].wbs),'1.2');
      await click('#btnUndo');
      assert.equal(await p.evaluate(()=>state.lines[1].wbs),'');
      await click('#bulkDup');
      await p.waitForFunction(()=>state.lines.length===3);
      await click('#btnUndo');
      assert.equal(await p.evaluate(()=>state.lines.length),2);
      await click('#deskAll');
      await p.fill('#deskSearch','Mounting');
      await p.waitForFunction(()=>document.querySelector('#deskCount').textContent==='1 / 2');
      await click('#linesTbody tr[data-id=mount] .rowSelect');
      await tab('fiscal');
      assert.deepEqual(await p.locator('.fy-program td').allTextContents(),['$70','$70','$140']);
      await tab('inputs');
      assert.equal(await p.inputValue('#deskSearch'),'Mounting');
      assert.ok(await p.isChecked('#linesTbody tr[data-id=mount] .rowSelect'));
      const base=await run();
      await tab('compare'); await click('#comparePinRun');
      await p.getByRole('button',{name:'Unpin',exact:true}).waitFor();
      await tab('inputs');
      const cost=p.locator('#linesTbody tr[data-id=mount] [data-k=baseCost]');
      await cost.fill('120');await cost.press('Tab');
      assert.match(await p.locator('#runStamp').textContent(),/Edited since run/);
      await tab('fiscal');
      assert.deepEqual(await p.locator('.fy-program td').allTextContents(),['$80','$80','$160']);
      await tab('checks');
      assert.match(await p.locator('#desk-checks').innerText(),/since the last run/);
      await tab('inputs');
      const candidate=await run();
      await tab('charts');
      await p.locator('#pinOverlay').waitFor();
      assert.ok((await download('#savePlot')).includes(base.slice(0,8)));
      await click('[data-plot=hist]');
      await click('#plotData');
      await p.locator('#histCanvas-data tbody tr').first().waitFor();
      await click('[data-plot=fy]');
      assert.match(await p.locator('#plotArea').textContent(),/marginal FY P80/);
      await click('[data-plot=rank]');
      assert.match(await p.locator('#plotArea').textContent(),/association/i);
      await click('[data-plot=cdf]');
      await click('#btnUseP80');
      const report=await download('#decisionDownload');
      assert.ok(report.includes(candidate)&&report.includes('<svg')&&report.includes('1000 of 1000'));
      const pkg=JSON.parse(decodeURIComponent(report.match(/href="data:application\/json;charset=utf-8,([^"]+)"/)[1]));
      assert.equal(pkg.scenario.lines[0].baseCost,120);
      assert.equal(pkg.schemaVersion,2);
      await tab('compare');
      const evidence=JSON.parse(await download('#compareDownload'));
      assert.equal(evidence.baseline.meta.runId,base);
      assert.equal(evidence.candidate.meta.runId,candidate);
      assert.equal(evidence.metrics[0][3],20);
      assert.deepEqual(evidence.fiscal.map(r=>r[3]),[10,10]);
      await p.reload();
      await p.waitForFunction(()=>runEvidence.ready);
      assert.equal(await p.evaluate(()=>lastResultsFull?.totals.length),1000);
      assert.equal(await p.evaluate(()=>state.lastMeta.runId),candidate);
      assert.equal(await cost.inputValue(),'120');
      await tab('compare');
      assert.equal(await p.inputValue('#compareBaselineSource'),base);
      await tab('fiscal');
      await load(model);
      await p.reload();
      assert.equal(await p.evaluate(()=>state.lastMeta),null);
      await tab('fiscal');
      assert.deepEqual(await p.locator('.fy-program td').allTextContents(),['$70','$70','$140']);
      await load(pkg);
      await run();
      assert.equal(await p.evaluate(()=>state.lastSummary.pe),160);
      await tab('inputs');
      await cost.fill('-1');await cost.press('Tab');
      await click('#btnRun');
      await p.locator('#desk-checks [data-level=error] li').first().waitFor();
      assert.equal(await p.evaluate(()=>state.lastSummary.pe),160);
      assert.deepEqual(problems,[]);
      console.log('PASS daily workflow at',width,'px · BY 140 → 160 · +10/+10 · v1 to v2 · reload and replay · no console errors');
      await p.close();
    }
  }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
