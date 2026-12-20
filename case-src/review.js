// Versioned review sidecars. A digest checks integrity, never authorship.
// Sorted object keys, original array order, JSON numbers, UTF-8. No locale formatting.
const caseReview=(()=>{
  const LIMIT=12*1024*1024, CAP=96*1024*1024;
  const records=new Map(), runIds=new Map(), sizes=new Map(), unsaved=new Set(), order=new Map();
  const hashPattern=/^[a-f0-9]{64}$/;
  const encoder=new TextEncoder();
  const requireValue=(ok,message)=>{if(!ok)throw Error(message);};
  const plain=v=>v!==null && typeof v==="object" && !Array.isArray(v);
  const text=(v,n=256)=>typeof v==="string" && !!v.trim() && v.length<=n;
  const cents=x=>Number.isFinite(x) && x>=0 && x<=1e13 && Math.round(x*100)/100===x;
  let database, loading, queue=Promise.resolve(), notice="", operationError="", pending=0;
  function inspect(root){
    let nodes=0;
    function walk(v,d){
      requireValue(d<=32 && ++nodes<=900000,"Review exceeds the structural limit.");
      if(typeof v==="number") requireValue(Number.isFinite(v),"Nonfinite value in review.");
      if(typeof v==="string") requireValue(v.length<=262144,"Review text is too long.");
      if(v && typeof v==="object"){
        for(const k of Object.keys(v)){
          requireValue(!["__proto__","constructor","prototype"].includes(k) && k.length<=512,"Invalid review field.");
          walk(v[k],d+1);
        }
      }
    }
    walk(root,0);
  }
  async function hash(value){
    requireValue(!!globalThis.crypto?.subtle,"SHA-256 is unavailable. Use a modern browser offline or on localhost.");
    const bytes=encoder.encode(stableModelJSON(value));
    requireValue(bytes.length<=LIMIT,"Review exceeds 12 MiB.");
    const raw=await crypto.subtle.digest("SHA-256",bytes);
    return Array.from(new Uint8Array(raw),b=>b.toString(16).padStart(2,"0")).join("");
  }
  function unique(rows,kind,max){
    requireValue(Array.isArray(rows) && rows.length<=max && rows.every(r=>plain(r) && text(r.id)) &&
      new Set(rows.map(r=>r.id)).size===rows.length,"Missing or duplicate "+kind+" ID, or too many entries.");
  }
  function validateRun(run){
    const m=run?.meta, src=m?.inputs, st=src?.settings, fy=run?.fy;
    requireValue(plain(src) && plain(st) && plain(src.inflationTables) && text(m.runId) &&
      text(m.engineVersion) && text(m.methodVersion) && m.modelSchema===3 && m.units==="USD" &&
      text(m.quantileConvention) && text(m.ranAt) && text(m.sampling) && Number.isInteger(m.seed) &&
      ["TY","BY"].includes(m.outputBasis) && Number.isInteger(m.baseYearFY) &&
      ["iterations","seed","sampling","baseYearFY","outputBasis"].every(k=>m[k]===st[k]) &&
      plain(m.layers) && stableModelJSON(m.layers)===stableModelJSON(st.layers),"Missing or inconsistent run settings.");
    unique(src.lines,"line",2500); unique(src.vars,"variable",2500);
    unique(st.riskEvents??[],"event",1000); unique(run.lines,"result line",5000);
    for(const event of st.riskEvents??[])unique(event.allocations,"allocation",2000);
    requireValue(src.lines.length>0 && src.lines.every((l,i)=>run.lines[i]?.id===l.id &&
      typeof l.name==="string" && (l.baseMode==="FORMULA" ? text(l.baseExpr,16384) : Number.isFinite(l.baseCost) && l.baseCost>=0)) &&
      src.vars.every(v=>text(v.name,512)),"Invalid cost line, formula or variable.");
    requireValue(Array.isArray(run.warnings) && run.warnings.every(w=>typeof w==="string") &&
      Array.isArray(m.indexWarnings) && m.indexWarnings.every(w=>typeof w==="string"),"Invalid warning list.");
    requireValue(Array.isArray(run.totals) && run.totals.length===m.iterations && m.iterations>0 && m.iterations<=200000 &&
      run.totals.every((v,i,a)=>Number.isFinite(v) && v>=0 && (!i || a[i-1]<=v)),"Missing, invalid or unsorted trial evidence.");
    requireValue(["pe","mean","p50","p80","p90","p10","min","max"].every(k=>Number.isFinite(run.summary?.[k]) && run.summary[k]>=0),
      "Missing program metrics.");
    const n=fy?.keys?.length, vector=v=>Array.isArray(v) && v.length===n && v.every(Number.isFinite);
    requireValue(Array.isArray(fy?.keys) && n && n<=512 && fy.keys.every((k,i,a)=>/^FY\d{4}$/.test(k) && (!i || a[i-1]<k)) &&
      vector(fy.mean) && vector(fy.p80) && run.lines.every((l,i)=>Number.isFinite(l.mean) &&
        (i>=src.lines.length || Number.isFinite(l.pointBY) && vector(l.pointWeights) && vector(l.pointFactors))),"Missing line or fiscal evidence.");
    requireValue(plain(run.wbs) && Array.isArray(run.wbs.model?.nodes) && Array.isArray(run.wbs.stats) &&
      run.wbs.stats.length===run.wbs.model.nodes.length,"Missing WBS evidence.");
  }
  function decisionFor(run,params){
    const {budget,target,increment,budgetSource,comparedRunIds=[],exclusions=[],revisionOf=null}=params;
    requireValue(cents(budget) && cents(increment) && increment>0,"Enter a budget from $0 to $10 trillion and a positive increment in whole cents.");
    requireValue(target>0 && target<=1 && Math.round(target*100)/100===target,"Choose a whole percentage from 1 through 100.");
    requireValue(["analyst","floor","limit"].includes(budgetSource) && (!revisionOf || hashPattern.test(revisionOf)),"Invalid decision source.");
    for(const a of [comparedRunIds,exclusions])requireValue(Array.isArray(a) && a.length<=100 && a.every(s=>text(s,512)) &&
      new Set(a).size===a.length,"Review scope must contain distinct, nonempty entries.");
    const coverage=caseVerify.coverage(run.totals,budget,target,increment);
    requireValue(budgetSource!=="floor" || budget===coverage.minimum,"Budget differs from the selected funding floor.");
    return {schemaVersion:1,runId:run.meta.runId,budget,target,increment,budgetSource,comparedRunIds,exclusions,revisionOf,coverage};
  }
  async function seal(run,decision){
    const [modelHash,trialsHash,runHash]=await Promise.all([hash(JSON.parse(modelSignature(run.meta.inputs))),hash(run.totals),hash(run)]);
    const decisionHash=await hash({runHash,decision});
    const header={type:"CASE_RUN_REVIEW",schemaVersion:1,algorithm:"SHA-256",canonical:"CASE-JSON-1",modelHash,trialsHash,runHash,decisionHash};
    return freezeRunInputs({...header,id:await hash(header),run,decision});
  }
  async function validate(raw){
    requireValue(raw?.type==="CASE_RUN_REVIEW" && raw.schemaVersion===1 && raw.algorithm==="SHA-256" && raw.canonical==="CASE-JSON-1" &&
      raw.decision?.schemaVersion===1 && hashPattern.test(raw.id),"Expected a CASE run review v1. A scenario or aggregate report lacks the required evidence.");
    inspect(raw);
    const copy=JSON.stringify(raw);
    requireValue(encoder.encode(copy).length<=LIMIT,"Review exceeds 12 MiB.");
    // Clone before the first await. Callers cannot mutate the content while hashing.
    const record=JSON.parse(copy);
    const {run,decision}=record;
    validateRun(run);
    requireValue(run.meta.methodVersion==="CASE-MC-5.2 / beta-PERT quantile / empirical WBS / lognormal fit v2" &&
      run.meta.quantileConvention==="Ascending values, zero-based index round(p * (n - 1))" &&
      ["MC","LHS"].includes(run.meta.sampling),"This statistical method is unsupported by review v1.");
    const signed=await seal(run,decision);
    requireValue(Object.keys(record).length===Object.keys(signed).length && Object.keys(signed).every(k=>
      k==="run" || k==="decision" || record[k]===signed[k]),"Integrity check failed. Obtain the original evidence or rerun the estimate.");
    requireValue(stableModelJSON(decision)===stableModelJSON(decisionFor(run,decision)),"Decision or counts disagree with the trials.");
    return signed;
  }
  function open(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open("case_v5_reviews_v1:"+location.pathname,1);
      req.onupgradeneeded=()=>req.result.createObjectStore("reviews");
      req.onerror=req.onblocked=()=>reject(Error("Unable to open review library."));
      req.onsuccess=()=>resolve(req.result);
    });
  }
  function transaction(mode,op){
    return new Promise((resolve,reject)=>{
      const tx=database.transaction("reviews",mode);
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error("Review transaction aborted."));
      try{op(tx.objectStore("reviews"))}catch(e){tx.abort();reject(e)}
    });
  }
  function index(record,size){
    runIds.set(record.run.meta.runId,record.runHash);
    sizes.set(record.id,size);
    records.set(record.id,record);
  }
  function checkBatch(batch){
    const ids=new Map(runIds), bytes=new Map(sizes);
    for(const rec of batch){
      const key=rec.run.meta.runId;
      requireValue(!ids.has(key) || ids.get(key)===rec.runHash,"A different result already uses this run ID.");
      ids.set(key,rec.runHash);
      if(!bytes.has(rec.id)) bytes.set(rec.id,encoder.encode(JSON.stringify(rec)).length);
      requireValue(bytes.get(rec.id)<=LIMIT,"Review exceeds 12 MiB.");
    }
    requireValue(bytes.size<=128 && [...bytes.values()].reduce((a,b)=>a+b,0)<=CAP,"Review library full (128 records or 96 MiB). Export and remove older records first.");
    return bytes;
  }
  async function restore(){
    if(!loading)loading=(async()=>{
      if(diagnosticChild)return;
      try{
        database=await open();
        const rows=[];
        await transaction("readonly",s=>{
          s.openCursor().onsuccess=e=>{
            const c=e.target.result;
            if(c){rows.push([c.key,c.value]);c.continue()}
          };
        });
        for(const [key,v] of rows){
          try{
            const r=await validate(v.record);
            requireValue(key===r.id,"Mismatched library key.");
            order.set(key,Number(v.savedAt)||0);
            index(r,checkBatch([r]).get(r.id));
          }catch{notice="Some saved reviews failed validation. Restore the originals from your exports."}
        }
      }catch{notice="Review storage unavailable. Export any new evidence before closing."}
    })();
    return loading;
  }
  function notify(){
    document.dispatchEvent(new Event("case:review"));
    for(const e of document.querySelectorAll("[data-review-notice]"))e.textContent=status();
  }
  function status(){
    return [pending?"Preparing frozen evidence…":"",notice,operationError,unsaved.size?unsaved.size+" review(s) only in memory. Export before closing.":""].filter(Boolean).join(" ");
  }
  function enqueue(work){
    pending++;
    const task=queue.then(async()=>{await restore();return work()});
    // A successful retry clears the last operation error, never a persistent
    // storage or recovery warning. Neither is part of the frozen evidence.
    queue=task.then(()=>{operationError=""},error=>{operationError=error.message}).finally(()=>{pending--;notify()});
    return task;
  }
  const key=r=>r.id;
  async function put(batch,keepOnFailure=false){
    const sizes=checkBatch(batch);
    const fresh=batch.filter(r=>!records.has(r.id) || unsaved.has(r.id));
    if(fresh.length){
      try{
        requireValue(database && storageAccess.canWrite(),"Review storage paused.");
        await transaction("readwrite",store=>{
          for(const r of fresh)store.put({record:r,savedAt:Date.now()},key(r));
        });
        for(const r of fresh)unsaved.delete(r.id);
      }catch{
        if(!keepOnFailure)throw Error("Storage unavailable or full. No reviews imported. Keep the original files.");
        for(const r of fresh)unsaved.add(r.id);
      }
    }
    for(const r of batch)if(!records.has(r.id)){order.set(r.id,Date.now());index(r,sizes.get(r.id))}
    return batch;
  }
  function capture(result,warnings,choice){
    if(diagnosticChild)return;
    // Only the completed-run path calls this. Never upgrade a saved summary by inference.
    enqueue(async()=>{
      const run=JSON.parse(JSON.stringify({...result,warnings},(_,v)=>ArrayBuffer.isView(v)?Array.from(v):v));
      validateRun(run);
      const target=choice?.percentile>0 ? choice.percentile/100 : .8;
      const floor=caseVerify.coverage(run.totals,0,target,.01).minimum;
      const entered=cents(choice?.budget);
      const decision=decisionFor(run,{budget:entered?choice.budget:floor??1e13,target,increment:.01,
        budgetSource:entered?"analyst":floor==null?"limit":"floor"});
      const record=await seal(run,decision);
      try{await put([record],true)}
      catch(e){
        if(!e.message.startsWith("Review library full"))throw e;
        overflow=record;notice=e.message+" The latest review is temporary. Export before running again.";
      }
    });
  }
  let overflow=null;
  const ready=async()=>{await restore();await queue};
  const list=async()=>{await ready();return [...(overflow?[overflow]:[]),...Array.from(records.values()).reverse().sort((a,b)=>order.get(b.id)-order.get(a.id))]};
  const get=async id=>{await ready();return overflow?.id===id?overflow:records.get(id)};
  const revise=async(id,params)=>{
    const prior=await get(id);
    requireValue(prior,"Original review unavailable.");
    const d=decisionFor(prior.run,{...prior.decision,...params,budgetSource:"analyst",revisionOf:id});
    return enqueue(async()=>{
      const next=await seal(prior.run,d);
      await put([next],true);
      return next;
    });
  };
  const importMany=rows=>enqueue(async()=>{
    requireValue(Array.isArray(rows) && rows.length>0 && rows.length<=128,"Choose 1–128 review records.");
    const batch=[];
    for(const row of rows)batch.push(await validate(row));
    requireValue(new Set(batch.map(r=>r.id)).size===batch.length,"Duplicate review IDs.");
    return put(batch);
  });
  const remove=id=>enqueue(async()=>{
    if(overflow?.id===id){overflow=null;notice="";return}
    const r=records.get(id);
    requireValue(r && storageAccess.canWrite(),"Review unavailable or storage paused.");
    if(!unsaved.has(id))await transaction("readwrite",s=>s.delete(key(r)));
    unsaved.delete(id);records.delete(id);sizes.delete(id);order.delete(id);
    if(![...records.values()].some(other=>other.runHash===r.runHash))runIds.delete(r.run.meta.runId);
  });
  async function clear(){
    await ready();
    requireValue(database,"Review storage unavailable.");
    await transaction("readwrite",s=>{s.clear();s.count().onsuccess=e=>{if(e.target.result)s.transaction.abort()}});
    records.clear();runIds.clear();unsaved.clear();sizes.clear();order.clear();overflow=null;notice=operationError="";
  }
  return Object.freeze({ready,list,get,validate,importMany,import:async r=>(await importMany([r]))[0],revise,capture,remove,clear,status,hash,LIMIT,
    temporary:id=>unsaved.has(id)||id===overflow?.id});
})();
