// Exercise only synthetic records and inspect every part, including the chart
// workbooks. Set CASE_BRIEF_OUTPUT to an archive directory outside this site.
const {chromium}=require("playwright");
const fs=require("node:fs/promises"), path=require("node:path");
const {pathToFileURL}=require("node:url"), {createHash}=require("node:crypto");
const assert=require("node:assert/strict");
const entry=process.env.CASE_URL||pathToFileURL(path.resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href;
const output=process.env.CASE_BRIEF_OUTPUT;
const hash=b=>createHash("sha256").update(b).digest("hex");
function unpack(bytes,parent=""){
  const parts={};
  let i=0;
  while(bytes.readUInt32LE(i)===0x04034b50){
    assert.equal(bytes.readUInt16LE(i+8),0);
    const n=bytes.readUInt32LE(i+18),nameLen=bytes.readUInt16LE(i+26);
    const k=i+30+nameLen+bytes.readUInt16LE(i+28);
    const name=parent+bytes.toString("utf8",i+30,i+30+nameLen);
    const data=bytes.subarray(k,k+n);
    if(name.endsWith(".xlsx"))Object.assign(parts,unpack(data,name+"/"));
    else{
      assert.match(name,/\.(?:xml|rels)$/);
      assert.ok(!Object.hasOwn(parts,name));
      parts[name]=data.toString("utf8");
    }
    i=k+n;
  }
  assert.equal(bytes.readUInt32LE(i),0x02014b50);
  return parts;
}
(async()=>{
  if(output){
    const r=path.relative(path.resolve(__dirname,".."),path.resolve(output));
    assert(r.startsWith(".."+path.sep)||path.isAbsolute(r));
    await fs.mkdir(output,{recursive:true});
  }
  const save=async(name,b)=>{if(output)await fs.writeFile(path.join(output,name),b);};
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||process.env.CASE_BROWSER||"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try{
    const p=await b.newPage({viewport:{width:1440,height:960},offline:true,reducedMotion:"reduce"});
    p.setDefaultTimeout(9000);
    const issues=[];
    p.on("pageerror",err=>issues.push(err.message));
    p.on("console",msg=>{if(msg.type()==="error")issues.push(msg.text());});
    p.on("request",r=>{if(/^https?:/i.test(r.url()))issues.push(r.url());});
    const go=async()=>{
      await p.goto(entry);await p.waitForSelector("#desk");
      if(await p.isVisible("#btnWelcomeClose"))await p.click("#btnWelcomeClose");
    };
    const run=async cost=>{
      const before=await p.evaluate(cost=>{
        state.lines=[{...newLine(),id:"private-id",name:"=HYPERLINK(private-label)",notes:"private-note",
          baseCost:cost,baseMode:"NUMBER",dist:"DET",wbs:"1",inflRule:"OFF",phase:"PARTIAL_FISCAL",
          start:"2026-10-01",end:"2028-09-30",phasing:{type:"FLAT",start:"2026-10-01",end:"2028-09-30",fy:{}}}];
        state.vars=[];state.wbsTemplateId="";
        state.settings={...defaultModelSettings(),iterations:200,seed:17,baseYearFY:2027,sampling:"MC"};
        render();return state.lastMeta?.runId;
      },cost);
      await p.click("#btnRun");
      await p.waitForFunction(before=>diag.lastRunOk&&state.lastMeta.runId!==before,before);
      return p.evaluate(async()=>{
        const r=(await caseReview.list()).find(r=>r.run.meta.runId===state.lastMeta.runId);
        if(!r)throw Error("Missing review "+caseReview.status());
        return r.id;
      });
    };
    const ready=async()=>{
      await p.waitForFunction(()=>!document.querySelector("#cbExport")?.disabled||document.querySelector("#cbPreview")?.textContent.includes("unavailable"));
      assert.ok(await p.isEnabled("#cbExport"),await p.textContent("#cbStatus"));
    };
    const open=async id=>{
      await p.evaluate(async id=>openCaseBriefing(await caseReview.get(id),document.querySelector("#btnRun")),id);
      await ready();
    };
    const down=async selector=>{
      const [d]=await Promise.all([p.waitForEvent("download"),p.click(selector)]);
      return fs.readFile(await d.path());
    };
    const upload=async(sel,name,buffer)=>p.setInputFiles(sel,{name,mimeType:"application/octet-stream",buffer});
    const inspect=async(bytes,notes)=>{
      const parts=unpack(bytes);
      const names=Object.keys(parts).join("\n"),all=Object.values(parts).join("\n");
      assert.doesNotMatch(names,/docProps|customXml|comments|media|oleObject|vba|externalLinks/i);
      assert.doesNotMatch(all,/private-(?:note|label|id)|HYPERLINK|TargetMode="External"|<f>|<script|\.case\.json/i);
      assert.equal(/notesSlides/.test(names),notes);
      assert.equal(/Sample note &amp; &lt;test&gt;/.test(all),notes);
      assert.match(names,/charts\/chart2.xml/);
      assert.match(names,/aggregate2.xlsx\/xl\/worksheets\/sheet1.xml/);
      assert.match(all,/<a:tbl>/);
      assert.match(all,/<c:barChart>/);
      assert.deepEqual(await p.evaluate(parts=>Object.entries(parts).filter(([,body])=>
        new DOMParser().parseFromString(body,"application/xml").querySelector("parsererror")).map(([name])=>name),parts),[]);
      return parts;
    };
    await go();
    const base=await run(100), active=await run(140);
    await p.click("#tab-checks");await p.locator("#reviewRun").press("Enter");
    await p.locator("#reviewBriefing").press("Enter");await ready();
    assert.match(await p.innerText("#cbPreview"),/\$140\.00/);
    assert.equal(await p.inputValue("#cbDisclosure"),"Summary only");
    const summary=await down("#cbExport");
    await inspect(summary,false);await save("summary.pptx",summary);
    await p.selectOption("#cbBaseline",base);await ready();
    await p.selectOption("#cbDisclosure","Analyst text and notes");await ready();
    await p.fill("#cbNotes","Sample note & <test>");await ready();
    await p.fill("#cbComment","Confirm the fiscal profile.");await ready();
    assert.match(await p.textContent("#cbIndex"),/1 of 5/);
    await p.locator("#cbNext").press("Enter");
    assert.match(await p.textContent("#cbPreview"),/FY2027/);
    if(output)await p.screenshot({path:path.join(output,"composer.png")});
    await p.click("#cbPrev");
    await p.click("#cbReview summary");
    await p.fill("#cbReason","Reconcile the total and annual means.");
    await p.click("#cbRequest");
    assert.ok(await p.isEnabled("#cbSign"),await p.innerText("#cbLimits"));
    await p.fill("#cbReason","Reviewed synthetic fixture against the frozen run.");
    await p.check("#cbAccept");await p.click("#cbSign");
    assert.match(await p.innerText("#cbState"),/Reviewed/);
    const report=await down("#cbExport"),sidecar=await down("#cbSave"),v=JSON.parse(sidecar);
    assert.equal(v.state,"Reviewed");assert.equal(v.file,hash(report));
    assert.equal(v.plan.record,active);assert.equal(v.plan.options.baseline,base);
    const parts=await inspect(report,true);
    assert.match(parts["ppt/slides/slide5.xml"],/\$40\.00/);
    await save("reviewed.pptx",report);await save("reviewed.json",sidecar);
    await p.fill("#cbNotes","Changed note");await ready();
    assert.match(await p.textContent("#cbState"),/Draft/);
    const changed=await down("#cbExport");
    assert.notEqual(hash(changed),v.file);
    await p.selectOption("#cbDisclosure","Summary only");await ready();
    const privateCopy=Object.values(await inspect(await down("#cbExport"),false)).join("");
    assert.doesNotMatch(privateCopy,/Changed note|Confirm the fiscal/);
    await p.keyboard.press("Escape");await p.waitForSelector("#caseBriefDialog",{state:"detached"});
    assert.equal(await p.evaluate(()=>document.activeElement.id),"reviewBriefing");
    await go();await open(active);
    await p.click("#cbRecover summary");
    const load=async blob=>upload("#cbManifestFile","review.json",blob);
    await load(Buffer.from(sidecar.toString().replace("Reviewed synthetic","INVALID")));
    await p.getByText(/Invalid, altered/).waitFor();
    await load(sidecar);
    await p.getByText(/Review file loaded/).waitFor();
    await p.click("#cbRestore");await ready();
    assert.match(await p.innerText("#cbState"),/Reviewed/);
    const verify=async bytes=>upload("#cbVerifyFile","verify.pptx",bytes);
    await verify(report);await p.getByText(/Exact byte match/).waitFor();
    const altered=Buffer.from(report);altered[64]^=1;
    await verify(altered);await p.getByText(/File differs/).waitFor();
    await p.keyboard.press("Escape");await p.waitForSelector("#caseBriefDialog",{state:"detached"});
    const revised=await p.evaluate(async id=>(await caseReview.revise(id,{budget:141})).id,active);
    await open(revised);await p.click("#cbRecover summary");await load(sidecar);
    await p.getByText(/Review file loaded/).waitFor();
    assert.ok(await p.isDisabled("#cbRestore"));
    assert.match(await p.innerText("#cbDifference"),/Different source/);
    assert.match(await p.innerText("#cbState"),/Draft/);
    await p.evaluate(()=>{document.body.dataset.theme="dark";});
    for(const width of [390,320]){
      await p.setViewportSize({width,height:780});
      assert.ok(await p.locator("#caseBriefDialog").evaluate(x=>x.scrollWidth<=x.clientWidth+1&&x.querySelector(".cb-body").scrollWidth<=x.querySelector(".cb-body").clientWidth+1));
      if(output&&width===390)await p.screenshot({path:path.join(output,"phone.png")});
    }
    await p.keyboard.press("Escape");await p.waitForSelector("#caseBriefDialog",{state:"detached"});
    await p.setViewportSize({width:1300,height:860});
    const changedInput=await run(150);
    await open(changedInput);await p.click("#cbRecover summary");await load(sidecar);
    await p.getByText(/Review file loaded/).waitFor();
    assert.ok(await p.isDisabled("#cbRestore"));
    assert.match(await p.innerText("#cbDifference"),/S.mean changed/);
    assert.match(await p.innerText("#cbState"),/Draft/);
    await p.keyboard.press("Escape");await p.waitForSelector("#caseBriefDialog",{state:"detached"});
    // Deliberately bypass the signed-record importer to test a failing arithmetic
    // check on the export boundary, even if a record were to come from elsewhere.
    await p.evaluate(async id=>{
      const r=structuredClone(await caseReview.get(id));
      r.run.summary.mean+=1;
      openCaseBriefing(r,document.querySelector("#btnRun"));
    },changedInput);
    await ready();await p.click("#cbReview summary");
    await p.fill("#cbReason","Intentional arithmetic discrepancy.");
    await p.click("#cbRequest");
    assert.ok(await p.isDisabled("#cbSign"));
    assert.match(await p.textContent("#cbLimits"),/Review blocked/);
    await p.fill("#cbReason","Correct the arithmetic.");await p.click("#cbReject");
    assert.match(await p.textContent("#cbState"),/Changes requested/);
    assert.deepEqual(issues,[]);
    console.log("PASS native editable PPTX, XML and workbook privacy, deterministic bytes, review transitions, altered file, changed note, decision binding, reload and phone.");
  }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
