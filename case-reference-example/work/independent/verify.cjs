// Verify the saved CASE package through its normal browser import and run controls.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const years = Array.from({length:23}, (_,i) => 2024+i);
const sourceIds = ['ACE205016','ACE205017','ACE205100','ACE205118','ACE205119','ACE118000','ACE109000'];
const labels = ['Contractor program management','Government program management','Sustaining program management',
  'Maintenance labor A','Maintenance labor B','Quality allowance A','Quality allowance B'];
const sha = bytes=>createHash('sha256').update(bytes).digest('hex');
const sum = numbers=>numbers.reduce((a,b)=>a+b,0);
const maxAbs = numbers=>Math.max(...numbers.map(Math.abs));
const tol = 0.01;
function check(actual,expected,label){
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual-expected)<tol,
    label + ' actual ' + actual + ', expected ' + expected);
}
async function run(browser,app,pkg){
  const context = await browser.newContext();
  try{
    const page = await context.newPage();
    await page.goto(pathToFileURL(path.resolve(app)).href);
    await page.locator('#packFile').setInputFiles({name:'cost-equations.case.json',mimeType:'application/json',buffer:pkg});
    await page.locator('#btnImportApply').waitFor({state:'visible'});
    await page.locator('#btnImportApply').evaluate(button=>button.click());
    await page.waitForFunction(()=>state.lines.some(line=>line.id==='ACE205016'));
    await page.locator('#btnRun').evaluate(button=>button.click());
    await page.waitForFunction(()=>Boolean(state.lastMeta?.runId));
    return await page.evaluate(()=>({fy:state.lastFy,lines:state.lastLines,summary:state.lastSummary,
      model:state.lastWbs.model.nodes.map((n,i)=>({key:n.key,mean:state.lastWbs.stats[i].mean})),
      version:document.title,runId:state.lastMeta.runId}));
  }finally{await context.close();}
}
function group(result,id){
  const sublines=result.lines.filter(x=>x.id===id || x.id.startsWith(id+'_QC_PCT_'));
  assert.ok(sublines.length,id);
  for(const l of sublines) assert.equal(l.fyMean.length,years.length);
  return {ids:sublines.map(x=>x.id),total:sum(sublines.map(x=>x.mean)),
    annual:years.map((_,i)=>sum(sublines.map(x=>x.fyMean[i])))};
}
async function main(){
  const [source,app] = process.argv.slice(2);
  assert.ok(source && app,'Usage: node verify.cjs <Cases.json> <CASE.html>');
  const pkgFile=path.join(__dirname,'cost-equations.case.json');
  const [sourceBytes,appBytes,pkgBytes]=await Promise.all([source,app,pkgFile].map(v=>fs.readFile(v)));
  const records=JSON.parse(sourceBytes.toString(sourceBytes[0]===255?'utf16le':'utf8').replace(/^\uFEFF/,''));
  const references={};
  for(const record of records){
    const id=record['External Code'];
    if(!sourceIds.includes(id) && id!=='ACE205198') continue;
    assert.equal(record.Case,'Point Estimate');
    const key=record.Attribute;
    references[id] ??= {};
    assert.ok(!Object.hasOwn(references[id],key));
    assert.ok(key==='Total' || years.includes(Number(key)));
    assert.ok(String(record.Value).trim() && Number.isFinite(Number(record.Value)));
    references[id][key]=Number(record.Value)*1000;
  }
  for(const id of [...sourceIds,'ACE205198']) assert.equal(Object.keys(references[id]).length,years.length+1);
  const pkg=JSON.parse(pkgBytes);
  const browser=await chromium.launch({channel:process.env.CHROME_PATH?undefined:'chrome',executablePath:process.env.CHROME_PATH});
  try{
    const result=await run(browser,app,pkgBytes);
    assert.deepEqual(result.fy.keys,years.map(y=>'FY'+y));
    check(result.summary.stdev,0,'Point estimate dispersion');
    const lines=sourceIds.map((id,index)=>{
      const calc=group(result,id), ref=references[id];
      const aceAnnual=years.map(y=>ref[y]);
      const diffs=calc.annual.map((v,i)=>v-aceAnnual[i]);
      years.forEach((y,i)=>check(calc.annual[i],ref[y],id+' FY'+y));
      check(calc.total,ref.Total,id+' life cycle');
      check(sum(calc.annual),calc.total,id+' fiscal to life cycle');
      return {id,label:labels[index],caseLineIds:calc.ids,sourceTotalDollars:ref.Total,caseTotalDollars:calc.total,
        sourceAnnualDollars:aceAnnual,caseAnnualDollars:calc.annual,maxAnnualAbsDeltaDollars:maxAbs(diffs),
        lifecycleDeltaDollars:calc.total-ref.Total};
    });
    const sourceTotal=sum(lines.map(x=>x.sourceTotalDollars));
    const sourceAnnual=years.map((_,i)=>sum(lines.map(x=>x.sourceAnnualDollars[i])));
    const deltas=result.fy.mean.map((v,i)=>v-sourceAnnual[i]);
    years.forEach((y,i)=>check(result.fy.mean[i],sourceAnnual[i],'Program FY'+y));
    check(result.summary.pe,sourceTotal,'Program PE');
    check(result.summary.mean,sourceTotal,'Program mean');
    check(result.model.find(n=>n.key==='1').mean,sourceTotal,'WBS 1');
    const changed=structuredClone(pkg);
    changed.scenario.vars.find(v=>v.name==='SERVICE_RATE').value*=2;
    const doubled=await run(browser,app,Buffer.from(JSON.stringify(changed)));
    const impacted=new Set(['ACE205100','ACE205118','ACE205119']);
    for(const id of sourceIds){
      const factor=impacted.has(id)?2:1;
      const modified=group(doubled,id);
      check(modified.total,references[id].Total*factor,'Perturbation '+id);
      years.forEach((y,i)=>check(modified.annual[i],references[id][y]*factor,'Perturbation '+id+' FY'+y));
    }
    const sourceProgram=references.ACE205198.Total;
    const evidence={currency:'USD, CP2024',case:'Point Estimate',sourceWorkbookSha256:pkg.sourceWorkbookSha256,
      comparisonJsonSha256:sha(sourceBytes),caseHtmlSha256:sha(appBytes),scenarioSha256:sha(pkgBytes),
      version:result.version,browser:browser.version(),toleranceDollars:tol,fiscalYears:years,sourceProgramDollars:sourceProgram,
      scenarioTotalDollars:result.summary.pe,scopeShare:sourceTotal/sourceProgram,sourceScopeTotalDollars:sourceTotal,
      scopeLifecycleDeltaDollars:result.summary.pe-sourceTotal,maxScopeAnnualAbsDeltaDollars:maxAbs(deltas),
      maxLineAnnualAbsDeltaDollars:Math.max(...lines.map(l=>l.maxAnnualAbsDeltaDollars)),
      maxLineLifecycleAbsDeltaDollars:maxAbs(lines.map(l=>l.lifecycleDeltaDollars)),
      fiscalChecks:sourceIds.length*years.length,scopeFiscalChecks:years.length,
      sensitivity:{change:'Doubled SERVICE_RATE from 85 to 170 FY2023 USD in an in-memory copy',affected:[...impacted],
        passed:true,alteredScopeDollars:doubled.summary.pe},sourceScopeAnnualDollars:sourceAnnual,caseScopeAnnualDollars:result.fy.mean,lines};
    await fs.writeFile(path.join(__dirname,'check-results.json'),JSON.stringify(evidence,null,2)+'\n');
    console.log('PASS '+evidence.fiscalChecks+' line/FY checks, '+evidence.scopeFiscalChecks+' scope/FY checks, seven line totals, scope control, WBS control and shared-rate perturbation.');
    console.log(JSON.stringify(Object.fromEntries(Object.entries(evidence).filter(([k,v])=>!Array.isArray(v) && typeof v!=='object')),null,2));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
