// Exercise a clean local release with its actual browser policies. No public calls.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises"), os=require("node:os"), path=require("node:path"),http=require("node:http");
const {writeDemo,entry}=require("../case-src/demo.cjs");
const {makePreview,loadPreview}=require("../case-src/preview.cjs");
const {seal}=require("../case-src/policy.cjs");
const project=path.resolve(__dirname,"..");
const start=async server=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  return "http://127.0.0.1:"+server.address().port+"/";
};
async function main(){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"case-policy-"));
  const demo=writeDemo(path.join(dir,"training"));
  const local=loadPreview(demo);
  assert.throws(()=>loadPreview(path.join(project,entry)));
  const app=makePreview(local), demoURL=await start(app);
  const home=await fs.readFile(path.join(project,"index.html"),"utf8");
  const assets=[...home.matchAll(/(?:href|src)="\/(assets\/[\w.-]+)"/g)].map(match=>match[1]);
  const files=new Map(await Promise.all([...assets,"index.html",entry,"assets/probability-cabinet.webp"].map(async name=>[name,await fs.readFile(path.join(project,name))])));
  const full=files.get(entry).toString().replace(/\r\n/g,"\n");
  assert.equal(seal(full,false),full,"Build script and security policy must match");
  assert.doesNotMatch(full,/No data is transmitted|no data leaves your machine|most likely planning point|chance actual is below|Scenario package JSON \(schema v1\)/i);
  const site=http.createServer((req,res)=>{
    const name=req.url.slice(1)||"index.html";
    if(!files.has(name))return res.writeHead(404).end();
    const type={js:"text/javascript",css:"text/css",html:"text/html",webp:"image/webp"}[path.extname(name).slice(1)];
    res.writeHead(200,{"Content-Type":type+"; charset=utf-8"}).end(files.get(name));
  });
  const homeURL=await start(site),issues=[],calls=[];
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||process.env.CASE_BROWSER||"C:/Program Files/Google/Chrome/Application/chrome.exe"});
    const ctx=await browser.newContext({reducedMotion:"reduce",viewport:{width:1440,height:920}});
    ctx.setDefaultTimeout(14000);
    await ctx.route(/^https?:/,route=>{
      const u=route.request().url();
      if(![demoURL,homeURL].some(origin=>u.startsWith(origin))){issues.push("Unexpected external request");return route.abort();}
      calls.push(u);return route.continue();
    });
    const p=await ctx.newPage();
    p.on("pageerror",err=>issues.push(err.message));p.on("console",m=>{if(m.type()==="error")issues.push([m.text().slice(0,200),m.location()]);});
    const axe=await fs.readFile(require.resolve("axe-core/axe.min.js"),"utf8");
    const scan=async()=>{
      if(!await p.evaluate(()=>!!window.axe)) await p.evaluate(axe);
      return p.evaluate(async()=> (await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]},resultTypes:["violations"]})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));
    };
    await p.goto(homeURL);
    await p.fill("#query","CASE");
    await p.locator('#dossier a[href*="Cost_Analysis_Simulation"]').first().waitFor();
    await p.click("#site-privacy summary");
    assert.match(await p.innerText("#site-privacy"),/general inquiries/);
    assert.deepEqual(await scan(),[]);
    await p.goto(homeURL+entry);
    await p.waitForSelector("#casePrivacy");
    await p.click("#casePrivacy");
    assert.match(await p.innerText("#casePrivacyPanel"),/Preview working estimate/);
    await p.keyboard.press("Escape");
    assert.equal(await p.evaluate(()=>document.activeElement.id),"casePrivacy");
    const response=await p.goto(demoURL);
    const h=response.headers();
    assert.equal(h["x-frame-options"],"DENY");assert.equal(h["x-content-type-options"],"nosniff");
    assert.equal(h["referrer-policy"],"no-referrer");assert.match(h["permissions-policy"],/camera=\(\)/);
    assert.match(h["content-security-policy"],/frame-ancestors 'none'/);
    assert.match(h["content-security-policy"],/script-src 'sha256-/);assert.match(h["content-security-policy"],/connect-src 'none'/);
    await p.waitForSelector("#desk");
    const n=calls.length;
    assert.match(await p.innerText("#caseNotice"),/fictional data/);
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:800});
      await p.locator("#casePrivacy").press("Enter");
      assert.match(await p.innerText("#casePrivacyPanel"),/IP addresses/);
      assert.doesNotMatch(await p.innerText("#casePrivacyPanel"),/Preview working/);
      assert.equal(await p.locator("#casePrivacyPanel").evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      assert.deepEqual(await scan(),[]);
      await p.keyboard.press("Escape");
      assert.equal(await p.evaluate(()=>document.activeElement.id),"casePrivacy");
    }
    await p.setViewportSize({width:1380,height:900});
    await p.click("#btnRun");
    await p.waitForFunction(()=>diag.lastRunOk);
    await p.click("#tab-checks");await p.click("#check-engine");
    await p.waitForFunction(()=>!diagnosticInProgress && diag.lastSelfTest!=null,null,{timeout:120000});
    const selfTest=await p.locator("#selfTestOut").textContent();
    assert.ok(await p.evaluate(()=>diag.lastSelfTest.pass),JSON.stringify({issues,selfTest:selfTest.split("\n").filter(s=>/fail|error|timeout|missing/i.test(s))}));
    const copied=await p.evaluate(()=>{
      diag.lastError={where:"Fictional location",msg:"Fictional message",stack:"Fictional detail"};
      return diagnosticStatusText();
    });
    assert.doesNotMatch(copied,/Fictional/);assert.match(copied,/Engine test passed/);
    assert.equal(calls.length,n,"No network calls expected for estimate and diagnostics");
    assert.equal((await ctx.request.get(demoURL+"case-reference-example/Working-estimate-example.case.json")).status(),404);
    assert.deepEqual(issues,[]);
    console.log("PASS privacy and keyboard, portfolio navigation, four axe scans, preview headers, isolated self-test, diagnostic privacy and local-only run", browser.version());
  }finally{
    await browser?.close();app.close();site.close();
    await fs.unlink(demo);await fs.rmdir(path.dirname(demo));await fs.rmdir(dir);
  }
}
main().catch(err=>{console.error(err);process.exitCode=1});
