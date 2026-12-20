// Independent fixtures for the arithmetic inventory. Start in a fresh offline browser.
// Limits for the MC check are fixed in analyticBounds before any run.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const {runInNewContext}=require("node:vm");
const {chromium}=require("playwright");

// Only the checked-in verifier runs in this context. It cannot access the engine.
const api=runInNewContext(fs.readFileSync(path.join(__dirname,"../case-src/verify.js"),"utf8")+"\ncaseVerify");
const {coverage,check}=api;
const pick=(rows,path)=>{
  const row=rows.find(x=>x.path===path);
  assert.ok(row,"Missing path "+path);
  return row;
};
function clean(rows){
  assert.equal(new Set(rows.map(x=>x.path)).size,rows.length);
  assert.equal(rows.filter(x=>x.severity==="error").length,0,
    JSON.stringify(rows.filter(x=>x.severity==="error").slice(0,3)));
  for(const row of rows){
    assert.ok(["pass","fail","unsupported","missing evidence","not applicable"].includes(row.status));
    assert.ok(Number.isFinite(row.tolerance) && row.sources.length);
  }
}
function near(a,b,t=1e-7){assert.ok(Math.abs(a-b)<=t,a+" vs "+b+" within "+t);}
const targets=Array.from({length:504},(_,i)=>i+1);
const cases=[
  [targets,403,.8,1,{count:403,required:404,minimum:404,at:404,previous:403,below:403,met:false}],
  [targets,404,.8,.01,{count:404,required:404,minimum:404,at:404,previous:403.99,below:403,met:true}],
  [[.30,.29,.29,0],.28,.75,.01,{count:1,required:3,minimum:.29,at:3,previous:.28,below:1,met:false}],
  [[0,0,0],0,1,.01,{count:3,required:3,minimum:0,at:3,previous:null,below:null,met:true}],
  [[2,1.31,2,2.03],2.01,1,.05,{count:3,required:4,minimum:2.05,at:4,previous:2,below:3,met:false}],
  [[1.1200000000000003],1.12,1,.01,{count:0,required:1,minimum:1.13,at:1,previous:1.12,below:0,met:false}],
  [[1e14],1e13,1,.01,{count:0,required:1,minimum:null,at:null,previous:null,below:null,met:false}]
];
for(const [t,b,p,s,expected] of cases){
  const original=t.slice();
  assert.deepEqual({...coverage(t,b,p,s)},expected);
  assert.deepEqual(t,original,"Never reorder a captured result");
}
for(const p of [7,14,28,55,56,57,70,80,99,100]){
  assert.equal(coverage(targets.slice(0,100),100,p/100,.01).required,p);
}
for(const args of [[[],0,1,1],[[-.01],0,.8,1],[[NaN],0,.8,1],[[0],0,0,1],[[0],0,1.1,1],
  [[0],0,.5,0],[[0],-.01,.5,1],[[0],.011,.5,1],[[0],0,.8,1e14],[[0],0,.8,.001]])
  assert.throws(()=>coverage(...args));
const aggregate=check({summary:{pe:1,mean:1},meta:{iterations:1}});
assert.equal(pick(aggregate,"summary.pe").status,"missing evidence");
assert.equal(pick(aggregate,"summary.mean").status,"missing evidence");
assert.equal(aggregate.some(x=>x.status==="pass"),false);
const budget={budget:403,target:.8,increment:1,coverage:coverage(targets,403,.8,1)};
const evidence={meta:{iterations:504},totals:targets,summary:{p80:403}};
assert.equal(pick(check(evidence,budget),"summary.p80").status,"pass");
assert.equal(pick(check(evidence,{...budget,budget:404}),"decision.coverage").status,"fail");
assert.equal(pick(check(evidence,{...budget,coverage:{...budget.coverage,minimum:403}}),"decision.minimum").status,"fail");
const sum=[100+0+3,0+100+3];
assert.equal(pick(check({meta:{iterations:2},totals:sum,summary:{p80:203}}),"summary.p80").expected,103);
assert.equal(coverage(Array.from({length:10000},(_,i)=>i),7995,.80,1).met,false,"79.96% fails");

const layers={costUnc:false,varUnc:false,corr:false,riskReg:false,scheduleUnc:false};
const settings={baseYearFY:2027,outputBasis:"TY",seed:512,iterations:1000,sampling:"LHS",layers};
const base={name:"Part",wbs:"1.2.1",id:"part",appn:"3400",baseMode:"NUMBER",baseCost:100,dist:"DET",
  phase:"PARTIAL_FISCAL",start:"2026-10-01",end:"2027-09-30"};
const fixture={settings,vars:[],lines:[
  {...base,phasing:{type:"CUSTOM_FY",fy:{FY2027:50,FY2028:50}}},
  {...base,id:"fee",baseCost:40,wbs:"1.2",start:"2027-10-01",end:"2028-09-30"}],
  inflationTables:{"3400":{levels:{FY2026:100,FY2027:100,FY2028:110}}},wbsTemplateId:""};
const analyticBounds={mean:[100,1.6],stdev:[100/Math.sqrt(12),1.2],p80:[130,2.2]};
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try{
    const p=await browser.newPage({offline:true,reducedMotion:"reduce"});
    const problems=[];
    p.on("pageerror",e=>problems.push(e.message));
    p.on("request",r=>{if(/^https?:/.test(r.url())) problems.push(r.url());});
    await p.goto(process.env.CASE_TEST_URL || pathToFileURL(path.resolve(__dirname,"../Cost_Analysis_Simulation_Engine.html")).href);
    const floors=await p.evaluate(cases=>cases.map(([t,b,q])=>coverageFloor(t.slice().sort((x,y)=>x-y),Math.round(q*100))),cases);
    for(const [i,[t,b,q]] of cases.entries())assert.equal(floors[i],coverage(t,b,q,.01).minimum);
    const compute=async model=>{
      const run=await p.evaluate(inputs=>{
        const r=simulate(inputs);
        const {iterations,outputBasis,seed,baseYearFY,sampling}=inputs.settings;
        r.meta={iterations,outputBasis,seed,baseYearFY,sampling,units:"USD",inputs};
        return JSON.parse(JSON.stringify(r));
      },model);
      const rows=check(run);
      clean(rows);
      assert.equal(pick(rows,"summary.pe").status,"pass",JSON.stringify(pick(rows,"summary.pe")));
      for(const key of ["summary.mean","summary.p50","summary.p80","summary.stdev","summary.cv","rollup.lines.mean","rollup.fy.mean"]){
        assert.equal(pick(rows,key).status,"pass",key);
      }
      return {run,rows};
    };
    for(const [outputBasis,pe,annual] of [["BY",140,[50,90]],["TY",149,[50,99]]]){
      const {rows,run}=await compute({...fixture,settings:{...settings,outputBasis}});
      assert.equal(pick(rows,"summary.pe").expected,pe);
      assert.deepEqual(run.fy.mean,annual);
      assert.equal(pick(rows,"fy.FY2028.mean").expected,annual[1]);
      assert.equal(pick(rows,"wbs.1%2E2.mean").expected,pe);
      assert.equal(pick(rows,"appropriations.3400.mean").expected,pe);
      assert.equal(pick(rows,"lines.fee.FY2027.point").status,"not applicable");
      assert.equal(pick(rows,"lines.part.FY2027.weight").expected,.5);
      const corrupt=structuredClone(run);
      corrupt.lines[0].pointWeights[0]=.6;
      corrupt.wbs.stats[1].mean+=1;
      corrupt.fy.mean[1]-=1;
      corrupt.summary.p90=123;
      const faults=check(corrupt);
      for(const k of ["lines.part.FY2027.weight","wbs.1.mean","fy.FY2028.mean","summary.p90"]){
        assert.equal(pick(faults,k).status,"fail",k);
      }
      if(outputBasis==="TY"){
        delete run.meta.inputs.inflationTables["3400"].levels.FY2028;
        const incomplete=check(run);
        assert.equal(pick(incomplete,"lines.part.FY2028.point").status,"missing evidence");
        assert.match(pick(incomplete,"lines.part.FY2028.point").note,/provisional/);
        assert.equal(pick(incomplete,"summary.pe").status,"missing evidence");
      }
    }
    for(const [phase,start,end,expected] of [
      ["PARTIAL_FISCAL","2027-09-30","2027-10-01",.5],
      ["PARTIAL_FISCAL","2027-09-30","2028-02-29",1/153],
      ["FISCAL_ROUND","2027-09-30","2027-10-01",30/61],
      ["UNIFORM","2027-09-30","2027-10-02",.5],
      ["TRAP","2027-09-21","2027-10-10",.5]
    ]){
      const {rows}=await compute({...fixture,lines:[{...base,phase,start,end,wbs:""}]});
      near(pick(rows,"lines.part.FY2027.weight").expected,expected);
      near(pick(rows,"wbs.UNASSIGNED.mean").expected,100*expected+110*(1-expected));
    }
    const zero=await compute({...fixture,lines:[{...base,phasing:{type:"CUSTOM_FY",fy:{FY2027:100,FY2028:0}}},fixture.lines[1]]});
    assert.equal(pick(zero.rows,"lines.part.FY2028.point").expected,0);
    const off=await compute({...fixture,lines:[{...fixture.lines[1],inflRule:"OFF"}],inflationTables:{}});
    assert.equal(pick(off.rows,"summary.pe").expected,40);
    const variables=[
      {id:"qty",name:"QTY",type:"FY_SERIES",unit:"COUNT",basis:"NA",dist:"DET",series:{FY2027:2,FY2028:3}},
      {id:"rate",name:"RATE",type:"SCALAR",unit:"RATE",basis:"BY",byFY:2026,dist:"DET",value:10}];
    const linked={...fixture,vars:variables,inflationTables:{"3400":{levels:{FY2026:50,FY2027:100,FY2028:110}}},
      lines:[{...base,baseMode:"FORMULA",baseExpr:"QTY * RATE",fyDriver:"QTY"},
        {...base,id:"fee",baseMode:"FORMULA",baseExpr:"@{part} * 0.1"},
        {...base,id:"markup",baseMode:"FORMULA",baseExpr:"MAX(1,MIN(FLOOR(9.8),ABS(-7))) + ROUND(1.6) + CEIL(1.1) + 2^3 - 8 / 2"},
        {...base,id:"fixed",baseMode:"FORMULA",baseExpr:"QTY_FY2028 * RATE - LINE2"}]};
    const {run,rows}=await compute(linked);
    for(const [path,value] of [["lines.part.pointBY",100],["lines.part.FY2027.point",40],["lines.part.FY2028.point",66],
      ["lines.fee.pointBY",10],["lines.markup.pointBY",15],["lines.fixed.pointBY",50],["summary.pe",181]])
      near(pick(rows,path).expected,value);
    const broken=(edit,path="lines.part.pointBY")=>{
      const r=structuredClone(run);
      edit(r.meta.inputs);
      return pick(check(r),path);
    };
    for(const expr of ["@{part}","@{fee}","QTY + RATE","RATE * RATE","1 / 0","-1","1; fetch('bad')"]){
      assert.equal(broken(m=>m.lines[0].baseExpr=expr).status,"fail",expr);
    }
    assert.equal(broken(m=>m.lines[0].baseExpr="X + 1").status,"missing evidence");
    assert.equal(broken(m=>m.lines[0].baseExpr="(".repeat(100)+"1"+")".repeat(100)).status,"unsupported");
    assert.equal(broken(m=>m.vars[1].unit="INVALID").status,"fail");
    assert.equal(broken(m=>m.vars[1].unit="OTHER").status,"unsupported");
    assert.equal(broken(m=>m.lines[0].baseExpr="QTY * RATE * 2").status,"fail");
    assert.equal(broken(m=>m.vars[1].id="qty","inventory").status,"fail");
    assert.equal(broken(m=>m.lines[0].id=m.lines[1].id,"inventory").status,"fail");
    const fixedEvent={id:"shared",name:"Rework",activeCase:"untreated",untreated:{probability:1,low:100,high:100},
      mitigated:{probability:0,low:0,high:0},mitigation:"Check",overlap:"Extra only",
      allocations:[{id:"a",fy:2026,percent:60,wbs:"1",appn:"3400"},{id:"b",fy:2030,percent:40,wbs:"2",appn:"9999"}]};
    const shifted=await compute({
      ...linked,settings:{...settings,baseYearFY:2026,layers:{...layers,riskReg:true,scheduleUnc:true},
        riskEvents:[fixedEvent],scheduleCase:{probability:1,slipYears:1,extraYears:1,rationale:"Synthetic rehearsal"}},
      vars:[{...variables[0],series:{FY2026:2,FY2027:3}},variables[1]],
      lines:[{...linked.lines[0],scheduleEffect:"LABOR",extensionAnnualBY:10},
        {...base,id:"risk/shared/a",baseCost:0}],
      inflationTables:{"3400":{levels:{FY2026:1,FY2027:1.2,FY2028:1.5,FY2029:1.6,FY2030:1.8}},
        "9999":{levels:{FY2026:1,FY2030:2}}}
    });
    assert.equal(pick(shifted.rows,"summary.pe").expected,196);
    assert.equal(pick(shifted.rows,"summary.mean").expected,225);
    assert.equal(pick(shifted.rows,"risk.shared.mean").expected,140);
    assert.equal(pick(shifted.rows,"lines.part.FY2029.scheduleFactor").expected,1.6);
    delete shifted.run.meta.inputs.inflationTables["3400"].levels.FY2029;
    assert.equal(pick(check(shifted.run),"lines.part.FY2029.scheduleFactor").status,"missing evidence");
    assert.deepEqual([2026,2027,2028,2029,2030].map(y=>pick(shifted.rows,"fy.FY"+y+".mean").expected),[60,24,45,16,80]);
    assert.equal(pick(shifted.rows,"layers.scheduleUnc").status,"unsupported");
    assert.equal(pick(shifted.rows,"layers.riskReg").status,"unsupported");
    for(const [shape,expected] of [
      [{low:0,high:120},30],[{impactSpec:{kind:"TRI",version:1,low:0,mode:30,high:120}},25],
      [{impactSpec:{kind:"PERT",version:1,low:0,mode:30,high:120}},20],
      [{impactSpec:{kind:"LOGN_CV",version:1,mean:100,cv:40}},50],
      [{impactSpec:{kind:"LOGN_Q",version:1,p10:20,p90:20}},10]
    ]){
      const risk={id:"rework",name:"Rework",activeCase:"untreated",untreated:{probability:.5,...shape},
        mitigated:{probability:0,low:0,high:0},mitigation:"Check",overlap:"Extra only",
        allocations:[{id:"a",fy:2027,percent:100,wbs:"2",appn:"3400"}]};
      const {rows}=await compute({...fixture,settings:{...settings,layers:{...layers,riskReg:true},riskEvents:[risk]}});
      near(pick(rows,"summary.pe").expected,149+expected);
      assert.equal(pick(rows,"risk.rework.mean").status,"pass");
    }
    const means=[];
    for(const seed of [101,202,303,404,101]){
      const {run}=await compute({...fixture,settings:{...settings,sampling:"MC",iterations:10000,seed,
        layers:{...layers,costUnc:true}},lines:[{...base,dist:"UNIF",lowPct:-50,highPct:50}]});
      for(const [field,[expected,epsilon]] of Object.entries(analyticBounds))near(run.summary[field],expected,epsilon);
      means.push(run.summary.mean);
    }
    assert.equal(means[0],means[4]);
    assert.equal(new Set(means).size,4);
    const models=await p.evaluate(()=>buildReviewPackFromExample().scenarios.map(x=>x.payload));
    assert.equal(models.length,3);
    for(const model of models){
      const {run,rows}=await compute(model);
      const threshold=coverage(run.totals,200000000,.8,.01);
      assert.equal(threshold.at,16000);
      assert.equal(threshold.below,15999);
      const complete=check(run,{budget:200000000,target:.8,increment:.01,coverage:threshold});
      clean(complete);
      assert.equal(pick(check(run,{runId:"another",budget:200000000,target:.8,increment:.01,coverage:threshold}),"decision.invalid").status,"fail");
      assert.equal(pick(complete,"decision.minimum").status,"pass");
      assert.equal(pick(complete,"decision.coverage").status,"pass");
      assert.ok(!rows.some(r=>r.status==="missing evidence" && r.path.endsWith(".pointBY")));
      console.log("RAVENSHIELD",threshold.count,threshold.minimum,"checks",rows.length);
    }
    assert.deepEqual(problems,[]);
    console.log("PASS independent arithmetic, point and mean, budget floor, exceptions, repeated MC seeds",means,browser.version());
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
