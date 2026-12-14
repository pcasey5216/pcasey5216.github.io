// Offline transfer checks. The CSV text guard must round-trip literal apostrophes too.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const {chromium}=require("playwright");
const entry=process.env.CASE_URL || pathToFileURL(path.resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;

(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH || process.env.CASE_BROWSER || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try{
    const p=await b.newPage();
    const errors=[];
    p.on("pageerror",error=>errors.push(error.message));
    p.setDefaultTimeout(9000);
    await p.goto(entry);
    const click=id=>p.locator(id).evaluate(el=>el.click());
    const upload=(file,name,text)=>p.locator(file).setInputFiles({name,mimeType:name.endsWith(".csv")?"text/csv":"application/json",buffer:Buffer.from(text)});
    const apply=async()=>{
      await p.locator("#btnImportApply").waitFor({state:"visible"});
      assert.equal(await p.locator("#btnImportApply").isEnabled(),true,await p.locator("#importErrorsBody").textContent());
      await p.locator("#importMode").selectOption("REPLACE");
      await click("#btnImportApply");
    };
    const download=async id=>{
      const [d]=await Promise.all([p.waitForEvent("download"),click(id)]);
      const file=await fs.readFile(await d.path(),"utf8");
      if(d.suggestedFilename().endsWith(".csv")) assert.match(file,/^\uFEFF[^\uFEFF]/,"Excel CSV requires exactly one UTF-8 mark");
      return file;
    };
    if(await p.locator("#btnWelcomeClose").isVisible()) await click("#btnWelcomeClose");
    const names=["=2+2","   @formula","+3+4","-9+2","'quoted","'=literal","\t=TEST",'<em id="case-data-only">note</em>',"製品, α"];
    const model={
      settings:{baseYearFY:2027,sampling:"MC",iterations:200,seed:123},
      vars:[{id:"v",name:"V",unit:"COUNT",value:10,notes:"=never-a-formula"}],
      lines:names.map((name,i)=>({id:"id"+i,name,wbs:"1."+i,dist:"DET",baseMode:"NUMBER",baseCost:100+i,
        lowPct:-20,highPct:10,start:"2026-10-01",end:"2027-09-30",appn:"3400"}))
    };
    await upload("#packFile","v1.json",JSON.stringify({type:"CASE_SCENARIO_PACKAGE",schemaVersion:1,scenario:model}));
    await apply();
    const csv=await download("#btnDlLines");
    assert.ok(csv.includes("CASE_APOSTROPHE_V1"));
    for(const name of names.slice(0,7)) assert.ok(csv.includes("'"+name),name);
    assert.match(csv,/,DET,-20,10,/);
    await upload("#packFile","v1.csv",csv); await apply();
    assert.deepEqual(await p.evaluate(()=>state.lines.map(row=>row.name)),names);
    assert.equal(await p.locator("#case-data-only").count(),0);
    await click("#btnRun"); await p.waitForFunction(()=>diag.lastRunOk===true);
    const report=await download("#btnExport");
    assert.ok(report.includes("'=never-a-formula"));
    assert.ok(report.includes("'=2+2"));
    assert.equal(await p.locator("#case-data-only").count(),0);
    const clipboard=await p.evaluate(async()=>{
      let captured;
      Object.defineProperty(navigator,"clipboard",{value:{writeText:async v=>{captured=v;}}});
      document.querySelector("#btnCopyLines").click();
      return [captured,csvSafe(-32.5),tsvSafe(-32.5),tsvSafe("=A1\tother\nnext")];
    });
    assert.ok(clipboard[0].includes("'=2+2\t100"));
    assert.deepEqual(clipboard.slice(1),["-32.5","-32.5","'=A1 other next"]);
    const before=await p.evaluate(()=>modelSignature(state));
    for(const invalid of [{settings:{sampling:"unknown"},lines:[]},{settings:{layers:{corr:"false"}},lines:[]},{lines:Array(10001).fill({})}]){
      await upload("#packFile","invalid.json",JSON.stringify(invalid));
      await p.locator("#btnImportApply").waitFor({state:"visible"});
      assert.equal(await p.locator("#btnImportApply").isDisabled(),true);
      await click("#btnImportClose");
    }
    await upload("#scenarioFile","invalid.json",JSON.stringify(Array(101).fill({name:"sample",payload:{lines:[]}})));
    await p.waitForFunction(()=>document.querySelector("#statusBox").textContent.includes("100 scenarios"));
    const reads=await p.evaluate(()=>{
      let calls=0;
      const original=FileReader.prototype.readAsText;
      FileReader.prototype.readAsText=()=>{calls++;};
      try{
        for(const id of ["scenarioFile","packFile"]){
          const node=document.getElementById(id);
          Object.defineProperty(node,"files",{value:[{name:"oversize.json",size:20*1024*1024+1}],configurable:true});
          node.dispatchEvent(new Event("change",{bubbles:true}));
          delete node.files;
        }
      }finally{FileReader.prototype.readAsText=original;}
      return calls;
    });
    assert.equal(reads,0);
    assert.equal(await p.evaluate(()=>modelSignature(state)),before);
    assert.deepEqual(errors,[]);
    console.log("PASS transfers: legacy package, inert names, CSV and TSV text guards, signed numerics, atomic schema and pre-read byte limits.");
  }finally{await b.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
