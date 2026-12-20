// Pure checker for a captured CASE result. No production parser, fiscal helper,
// simulation, storage or DOM is used. See verify.md for the coverage boundary.
const caseVerify = (() => {
  const LIMIT = 10_000_000_000_000;
  const number = Number.isFinite;
  const nonnegative = x => number(x) && x>=0;
  const key = x => encodeURIComponent(String(x)).replaceAll(".","%2E");
  const total = values => {
    let sum=0, lost=0;
    for(const x of values){
      if(!number(x)) return NaN;
      const corrected=x-lost, next=sum+corrected;
      lost=next-sum-corrected;
      sum=next;
    }
    return sum;
  };
  const fail = message => {throw new Error(message);};
  function issue(status,note){
    throw Object.assign(Error(note),{status});
  }
  const unsupported = note => issue("unsupported",note);
  const missing = note => issue("missing evidence",note);
  const assert = (ok,note) => {if(!ok) fail(note);};
  function money(x){
    assert(nonnegative(x) && x<=LIMIT && Math.round(x*100)/100===x,
      "Enter whole cents from $0 through $10 trillion.");
    return Math.round(x*100);
  }
  // Treat the decimal target as entered, including 0.07 and 0.55 whose
  // products with 100 are just above integers in binary floating point.
  function need(n,target){
    assert(number(target) && target>0 && target<=1,"Target must be greater than zero and at most 100%.");
    const [mantissa,e="0"]=String(target).split("e");
    const digits=mantissa.replace(".","");
    const divisor=10n ** BigInt((mantissa.split(".")[1] || "").length - Number(e));
    return Number((BigInt(n)*BigInt(digits)+divisor-1n)/divisor);
  }
  function trials(t){
    assert((Array.isArray(t) || t instanceof Float64Array) && t.length>0 && t.length<=200000,
      "Retain 1 to 200,000 program trial totals to compute coverage.");
    const a=Array.from(t);
    assert(a.every(nonnegative),"Program trial costs must be finite and nonnegative.");
    if(a.some((x,i)=>i && x<a[i-1])) a.sort((x,y)=>x-y);
    return a;
  }
  const count = (values,x) => values.reduce((s,v)=>s+Number(v<=x),0);
  function coverage(totals,budget,target,increment){
    money(budget);
    const step=money(increment);
    assert(step>0,"The budget increment must be at least one cent.");
    const a=trials(totals), required=need(a.length,target);
    const k=count(a,budget), answer={count:k,required,met:k>=required};
    // Bisection on integer ticks avoids rounding a just-passing cent up twice.
    const bound=a[required-1];
    let low=0, high=Math.floor(LIMIT*100/step);
    if(high*step/100<bound) return {...answer,minimum:null,at:null,previous:null,below:null};
    while(low<high){
      const mid=Math.floor((low+high)/2);
      if(mid*step/100>=bound) high=mid;
      else low=mid+1;
    }
    const minimum=low*step/100, previous=low ? (low-1)*step/100 : null;
    const at=count(a,minimum), below=low ? count(a,previous) : null;
    assert(at>=required && (!low || below<required),"Coverage boundary could not be established.");
    return {...answer,minimum,at,previous,below};
  }

  // Recursive descent with explicit operator precedence. A numeric literal
  // has no declared dimension. CASE counts also represent scaled durations.
  function formula(text,resolve){
    if(typeof text!=="string" || !text.trim()) fail("A formula is missing.");
    if(text.length>4096) unsupported("Formula exceeds 4,096 characters.");
    const lex=/\s+|@\{[^}]+\}|[A-Za-z_][A-Za-z_0-9]*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[()+*/^,-]/y;
    const tokens=[];
    while(lex.lastIndex<text.length){
      const token=lex.exec(text)?.[0];
      if(!token) fail("Unrecognized token. Only arithmetic and named inputs are permitted.");
      if(token.trim()) tokens.push(token);
      if(tokens.length>512) unsupported("Formula exceeds 512 tokens.");
    }
    let pos=0;
    function value(n,d="literal"){
      assert(number(n),"Check for nonfinite arithmetic or division by zero.");
      return {n,d};
    }
    function unify(a,b){
      if(a==="literal") return b;
      if(b==="literal") return a;
      assert(a===b,"Incompatible units in addition, subtraction or comparison.");
      return a;
    }
    function unit(a,b,op){
      if(op==="+" || op==="-") return unify(a,b);
      if(op==="^"){
        if(a!=="literal" || b!=="literal") unsupported("Only constant powers are checked.");
        return a;
      }
      if(b==="literal" || b==="PERCENT") return a;
      if(op==="/"){
        if(a===b) return "literal";
        if(a==="DOLLARS" && b==="COUNT") return "RATE";
        if(a==="DOLLARS" && b==="RATE") return "COUNT";
        unsupported("This combination of units in a ratio requires review.");
      }
      if(a==="literal" || a==="PERCENT") return b;
      assert(a==="COUNT" || b==="COUNT","Multiplying two monetary values produces invalid cost units.");
      return a==="COUNT" && b==="COUNT" ? "COUNT" : "DOLLARS";
    }
    function expression(min,depth){
      if(depth>48) unsupported("Formula nesting exceeds 48 levels.");
      const token=tokens[pos++], name=token?.toUpperCase();
      let lhs;
      if(token==="("){
        lhs=expression(0,depth+1);
        assert(tokens[pos++]===")","Missing closing parenthesis.");
      }else if(token==="-"){
        const a=expression(4,depth+1);
        lhs=value(-a.n,a.d);
      }else if(token && /^[0-9.]/.test(token)){
        lhs=value(Number(token));
      }else if(token && /^[a-zA-Z_@]/.test(token)){
        if(tokens[pos]==="("){
          pos++;
          const args=[expression(0,depth+1)];
          while(tokens[pos]===","){pos++;args.push(expression(0,depth+1));}
          assert(tokens[pos++]===")","Missing function parenthesis.");
          if(name==="MIN" || name==="MAX"){
            const d=args.reduce((acc,x)=>unify(acc,x.d),"literal");
            lhs=value((name==="MIN"?Math.min:Math.max)(...args.map(x=>x.n)),d);
          }else{
            const op=new Map([["ROUND",Math.round],["FLOOR",Math.floor],["CEIL",Math.ceil],["ABS",Math.abs]]).get(name);
            if(!op) unsupported("Unrecognized function.");
            assert(args.length===1,"This function needs one argument.");
            lhs=value(op(args[0].n),args[0].d);
          }
        }else lhs=resolve(token[0]==="@" ? token : name);
      }else fail("Missing expression or reference.");
      while(pos<tokens.length){
        const op=tokens[pos], prec=op==="^" ? 3 : op==="*" || op==="/" ? 2 : op==="+" || op==="-" ? 1 : -1;
        if(prec<min) break;
        pos++;
        const rhs=expression(op==="^"?prec:prec+1,depth+1);
        const a=lhs.n, b=rhs.n;
        lhs=value(op==="+"?a+b:op==="-"?a-b:op==="*"?a*b:op==="/"?a/b:a**b,unit(lhs.d,rhs.d,op));
      }
      return lhs;
    }
    const result=expression(0,0);
    assert(pos===tokens.length,"Trailing expression without an operator.");
    if(!["literal","DOLLARS"].includes(result.d)) unsupported("A monetary unit cannot be established for this result.");
    assert(nonnegative(result.n),"A computed line cost is negative.");
    return result.n;
  }

  function annual(series){
    if(!series || Array.isArray(series) || typeof series!=="object") missing("Missing FY series.");
    const pairs=Object.entries(series);
    if(!pairs.length) missing("No fiscal years supplied.");
    if(pairs.length>250) unsupported("More than 250 fiscal years.");
    assert(pairs.every(([k,x])=>/^FY\d{4}$/.test(k)&&number(x)),"Invalid fiscal year or amount.");
    return new Map(pairs);
  }
  function date(value){
    assert(typeof value==="string" && /^\d{4}-\d{2}-\d{2}$/.test(value),"Use complete ISO dates.");
    const n=Date.parse(value+"T00:00:00Z");
    assert(number(n) && new Date(n).toISOString().slice(0,10)===value,"Invalid calendar date.");
    return n;
  }
  function weights(line,computed){
    const p=line.phasing || {};
    if(computed.annual) return new Map([...computed.annual].map(([y,n])=>[y,computed.n ? n/computed.n : 0]));
    const w=new Map();
    if(p.type==="CUSTOM_FY"){
      for(const [fy,x] of annual(p.fy)){
        assert(x>=0,"Negative custom weights are invalid.");
        w.set(fy,x);
      }
    }else{
      if(p.type && !["FLAT","TRAPEZOID"].includes(p.type)) unsupported("Unknown timing rule.");
      const mode=p.type==="TRAPEZOID" ? "TRAP" : (line.phase||"PARTIAL_FISCAL");
      if(!["PARTIAL_FISCAL","TRAP","UNIFORM","FISCAL_ROUND"].includes(mode)) unsupported("Unknown timing method.");
      const day=86400000, start=date(p.start||line.start), stop=date(p.end||line.end)+day;
      assert(stop>start,"End precedes start.");
      if(stop-start>day*366*250) unsupported("More than 250 schedule years.");
      // Accumulate touched calendar months into federal fiscal buckets.
      const first=new Date(start);
      let y=first.getUTCFullYear(), m=first.getUTCMonth();
      for(let t=Date.UTC(y,m,1);t<stop;t=Date.UTC(y,++m,1)){
        const next=Date.UTC(y,m+1,1);
        const fy="FY"+(y+Math.floor((m+3)/12));
        const size=mode==="UNIFORM" ? 1 : mode==="FISCAL_ROUND" ? (next-t)/day
          : (Math.min(next,stop)-Math.max(t,start))/day;
        w.set(fy,(w.get(fy)||0)+size);
      }
      if(mode==="TRAP"){
        // Independently evaluate the documented midpoint approximation.
        const ramp=(p.rampPct??line.rampPct??20)/100, skew=p.skew??line.skew??0;
        assert(number(ramp) && number(skew) && ramp>=0 && ramp<=0.45 && Math.abs(skew)<=1,"Invalid ramp or skew.");
        let elapsed=0;
        for(const [k,days] of w){
          const parts=Math.max(6,Math.ceil(days/14));
          let area=0;
          for(let j=1;j<=parts;j++){
            const t=(elapsed+days*(j-0.5)/parts)*day/(stop-start);
            const curved=t**(10**(0.6*skew));
            area+=ramp<=1e-9 ? 1 : Math.min(1,curved/ramp,(1-curved)/ramp);
          }
          elapsed+=days;
          w.set(k,days*area/parts);
        }
      }
    }
    const sum=total(w.values());
    if(!(sum>0)) missing("No positive weights. Date fallback requires review.");
    return new Map([...w].map(([y,n])=>[y,n/sum]));
  }

  function expectedImpact(c){
    assert(nonnegative(c?.probability) && c.probability<=1,"Invalid event probability.");
    const d=c.impactSpec||c, shape=c.impactSpec ? d.kind : "UNIF";
    if(c.impactSpec && d.version!==1) unsupported("Unknown conditional risk version.");
    if(shape==="LOGN_CV"){
      assert(number(d.mean)&&d.mean>0&&nonnegative(d.cv),"Invalid mean or CV.");
      return d.mean;
    }
    if(shape==="LOGN_Q"){
      assert(number(d.p10)&&d.p10>0&&number(d.p90)&&d.p90>=d.p10,"Invalid lognormal percentiles.");
      const a=Math.log(d.p10), b=Math.log(d.p90);
      return Math.exp((a+b)/2+((b-a)/2.563103131089201)**2/2);
    }
    if(!["UNIF","TRI","PERT"].includes(shape)) unsupported("Unknown conditional risk distribution.");
    assert(nonnegative(d.low)&&number(d.high)&&d.low<=d.high,"Invalid conditional risk range.");
    if(shape==="UNIF") return (d.low+d.high)/2;
    assert(number(d.mode)&&d.mode>=d.low&&d.mode<=d.high,"Invalid conditional risk mode.");
    const scale=shape==="PERT"?4:1;
    return (d.low+scale*d.mode+d.high)/(2+scale);
  }

  function calculate(model){
    const inputs=new Map(), refs=new Map(), cache=new Map(), seriesCache=new Map(), stack=new Set();
    const base="FY"+model.settings.baseYearFY;
    let effort=0;
    const ids=new Set();
    for(const v of model.vars){
      const name=String(v.name).trim().toUpperCase();
      assert(v.id && !ids.has(v.id),"Missing or duplicate variable ID.");
      ids.add(v.id);
      assert(name && !inputs.has(name),"Missing or duplicate input name.");
      inputs.set(name,v);
    }
    for(const line of model.lines){
      assert(line.id && !refs.has(line.id),"Missing or duplicate cost line ID.");
      refs.set(line.id,line);
    }
    function index(line,fy,sources){
      const a=line.appn;
      assert(/^\d{4}$/.test(a),"Appropriation code must have four digits.");
      const v=model.inflationTables?.[a]?.levels?.[fy];
      sources.add("meta.inputs.inflationTables."+a+".levels."+fy);
      if(v==null) missing("No "+a+" index for "+fy+". Any fallback value is provisional.");
      assert(number(v) && v>0,"Invalid "+a+" index for "+fy+".");
      return v;
    }
    function factor(line,fy,sources){
      if(line.inflRule && !["DEFAULT","OFF"].includes(line.inflRule)) unsupported("Unknown inflation rule.");
      if(model.settings.outputBasis==="BY" || line.inflRule==="OFF") return 1;
      return index(line,fy,sources)/index(line,base,sources);
    }
    function lineBase(line){
      if(cache.has(line)) return cache.get(line);
      if(stack.has(line)) fail("Circular line reference.");
      if(stack.size>=48) unsupported("Line dependency chain exceeds 48 levels.");
      const sources=new Set(["meta.inputs.lines."+key(line.id)]), values=new Map();
      const result={sources,values};
      stack.add(line);
      try{
        if(line.baseMode==="NUMBER"){
          sources.add("meta.inputs.lines."+key(line.id)+".baseCost");
          assert(nonnegative(line.baseCost),"A base amount must be finite and nonnegative.");
          result.n=line.baseCost;
        }else{
          assert(line.baseMode==="FORMULA","Invalid base mode.");
          sources.add("meta.inputs.lines."+key(line.id)+".baseExpr");
          const driver=line.fyDriver?.toUpperCase()||"";
          function lookup(token,year){
            let source;
            const m=/^LINE_?(\d+)$/.exec(token);
            if(m || token.startsWith("@")){
              const id=m ? model.lines[Number(m[1])-1]?.id : decodeURIComponent(token.slice(2,-1));
              const dep=refs.get(id);
              if(!dep) missing("Referenced line is absent from this revision.");
              sources.add("lines."+key(id)+".pointBY");
              const cost=lineBase(dep);
              if(cost.error) throw cost.error;
              source={d:"DOLLARS",n:cost.n};
            }else{
              const name=token===driver ? token+"_"+year : token;
              const sub=/^(.+)_(FY\d{4})$/.exec(name);
              if(inputs.has(name) && sub && inputs.get(sub[1])?.type==="FY_SERIES")
                fail("Ambiguous annual variable name.");
              const v=inputs.get(name) || (sub && inputs.get(sub[1]));
              if(!v) missing("Referenced variable is absent from this revision.");
              const path="meta.inputs.vars."+key(v.id);
              sources.add(path);
              if(v.unit==="OTHER" || v.basis==="TY") unsupported("Review unspecified units or then-year monetary input.");
              const dollar=v.unit==="DOLLARS" || v.unit==="RATE";
              assert((dollar && v.basis==="BY") || (["COUNT","PERCENT"].includes(v.unit) && v.basis==="NA"),
                "Variable units and dollar basis are inconsistent.");
              let n=v.value;
              if(v.type==="FY_SERIES"){
                if(!seriesCache.has(v)){
                  const series=annual(v.series);
                  seriesCache.set(v,{series,sum:total(series.values())});
                }
                const {series,sum}=seriesCache.get(v);
                const y=inputs.has(name)?null:sub[2];
                if(y) sources.add(path+".series."+y);
                n=y ? series.get(y) : sum;
              }else assert(v.type==="SCALAR" && inputs.has(name),"Invalid scalar reference.");
              if(n==null) missing("Variable has no recorded value for the requested year.");
              assert(number(n),"Variable must be numeric.");
              if(dollar && v.byFY!=null && "FY"+v.byFY!==base){
                assert(Number.isInteger(v.byFY),"Invalid variable base year.");
                n*=index(line,base,sources)/index(line,"FY"+v.byFY,sources);
              }
              source={d:v.unit,n};
            }
            if(values.size<12) values.set(token===driver?token+"_"+year:token,source.n);
            return source;
          }
          const evaluate=year=>{
            effort+=line.baseExpr?.length || 0;
            if(effort>500000) unsupported("Formula work limit reached.");
            return formula(line.baseExpr,token=>lookup(token,year));
          };
          if(driver){
            const v=inputs.get(driver);
            if(v?.type!=="FY_SERIES") missing("Annual driver is absent or lacks a fiscal series.");
            result.annual=new Map([...annual(v.series).keys()].sort().map(fy=>[fy,evaluate(fy)]));
            result.n=total(result.annual.values());
          }else result.n=evaluate(null);
          assert(nonnegative(result.n),"Computed line total is invalid.");
        }
      }catch(error){ result.error=error; }
      stack.delete(line);
      cache.set(line,result);
      return result;
    }
    return {lineBase,factor};
  }

  function check(run,decision){
    const rows=[], used=new Set(), annualKeys=run?.fy?.keys;
    const summary=run?.summary || {}, meta=run?.meta||{}, model=meta.inputs;
    const usd="USD "+(meta.outputBasis||"");
    function row(path,expected,observed,units,sources,note="",extra={},status="",tolerance){
      if(rows.length>=25000) unsupported("Inventory exceeds 25,000 rows. Reduce scope for a complete review.");
      assert(!used.has(path),"Duplicate evidence path.");
      used.add(path);
      if(tolerance==null) tolerance=number(expected) && units.startsWith("USD") ?
        Math.max(1e-7,2e-11*Math.abs(expected)) : 0;
      if(!status){
        if(expected==null || observed==null) status="missing evidence";
        else if(number(expected)) status=number(observed) && Math.abs(expected-observed)<=tolerance?"pass":"fail";
        else status=expected===observed?"pass":"fail";
      }
      const severity=status==="fail"?"error":status==="missing evidence"||status==="unsupported"?"warning":"info";
      const clean=v=>typeof v==="string" || number(v) || typeof v==="boolean" ? v : null;
      rows.push({path,status,expected:clean(expected),observed:clean(observed),units,tolerance,
        sources:Array.from(sources),severity,note,...extra});
    }
    function gap(path,status,note,sources,extra={},observed=null,units=""){
      row(path,null,observed,units,sources,note,extra,status);
    }
    function error(path,e,sources,extra={},observed=null,units=""){
      gap(path,e.status||"fail",e.message,sources,extra,observed,units);
    }
    function statistics(){
      const sources=["totals","meta.iterations"];
      const fields=["mean","p10","p50","p80","p90","min","max","stdev","cv","pePctl","pePercentile"];
      let a;
      try{
        if(!run?.totals?.length) missing("Program trials were not retained.");
        a=trials(run.totals);
        assert(a.length===meta.iterations,"Retained trial count differs from the run.");
      }catch(e){
        error("totals.length",e,sources);
        for(const k of fields) gap("summary."+k,"missing evidence","Complete trials required.",sources);
        gap("decision.coverage","missing evidence","Coverage requires all program trials.",sources);
        gap("decision.minimum","missing evidence","No verified funding boundary.",sources);
        return;
      }
      row("totals.length",meta.iterations,a.length,"trials",sources);
      const mean=total(a)/a.length;
      const stdev=Math.sqrt(total(a.map(x=>(x-mean)**2))/Math.max(1,a.length-1));
      const values={mean,min:a[0],max:a.at(-1),stdev,cv:mean>1e-12?stdev/mean:0};
      for(const p of [10,50,80,90]) values["p"+p]=a[Math.floor((p*(a.length-1)+50)/100)];
      for(const [name,x] of Object.entries(values)){
        const note=name.startsWith("p") ? "Program trial totals, sorted. Index rounded from p × (N − 1)."
          : name==="stdev" ? "Sample deviation from retained program trials." : "Computed from retained program trials.";
        const tolerance=name==="cv" ? 1e-10 : name==="mean" || name==="stdev" ? undefined : 0;
        row("summary."+name,x,summary[name],name==="cv"?"ratio":usd,sources,note,{},"",tolerance);
      }
      for(const field of ["pePctl","pePercentile"]){
        const fraction=number(summary.pe)?count(a,summary.pe)/a.length:null;
        row("summary."+field,fraction,summary[field],"fraction",["totals","summary.pe"],
          "Share at or below the recorded point estimate.");
      }
      if(!decision){
        gap("decision.coverage","not applicable","No decision selected.",["decision"]);
        return;
      }
      const src=["totals","decision.budget","decision.target","decision.increment"];
      try{
        if(decision.runId!=null) assert(meta.runId===decision.runId,"Decision references another run.");
        const {budget,target,increment,coverage:c}=decision;
        money(budget);
        const step=money(increment);
        assert(step>0,"Invalid funding increment.");
        const required=need(a.length,target), k=count(a,budget);
        row("decision.coverage",k,c?.count,"trials",src,"At or below budget. Denominator "+a.length+".");
        row("decision.required",required,c?.required,"trials",src,"Smallest whole count that reaches the target.");
        row("decision.met",k>=required,c?.met,"boolean",src,"Compare whole counts before display rounding.");
        // Derive the threshold again, this time by adjusting a candidate
        // tick directly. Check the count at both adjacent admissible amounts.
        const cost=a[required-1];
        let t=Math.floor(cost*100/step);
        if(t*step/100<cost) t++;
        if(t*step/100>LIMIT){
          gap("decision.minimum","unsupported","The passing budget is above $10 trillion.",src);
          return;
        }
        const x=t*step/100, n=count(a,x);
        assert(n>=required,"Recorded totals do not establish the target.");
        row("decision.minimum",x,c?.minimum,usd,src,"First passing budget. "+n+" of "+a.length+" trials qualify.",{},"",0);
        row("decision.at",n,c?.at,"trials",src);
        if(t===0){
          gap("decision.previous","not applicable","Zero is the minimum permitted budget.",src);
        }else{
          const prev=(t-1)*step/100, below=count(a,prev);
          assert(below<required,"The preceding budget also meets the target.");
          row("decision.previous",prev,c?.previous,usd,src,"Preceding increment. "+below+" of "+a.length+" trials qualify.",{},"",0);
          row("decision.below",below,c?.below,"trials",src);
        }
      }catch(e){ error("decision.invalid",e,src); }
    }

    function financial(){
      const msrc=["meta.inputs"];
      if(!model?.lines?.length || !model.settings || !Array.isArray(model.vars)){
        gap("summary.pe","missing evidence","No complete captured model. A summary cannot reconstruct excluded inputs.",msrc);
        return;
      }
      const {settings:s,lines,vars}=model;
      if(!Array.isArray(annualKeys) || !annualKeys.length) missing("No fiscal results retained.");
      if(annualKeys.length>250 || lines.length>2000 || vars.length>2000 || lines.length*annualKeys.length>30000)
        unsupported("This model exceeds the independent review size limit.");
      const years=new Set(annualKeys);
      assert(years.size===annualKeys.length && annualKeys.every(y=>/^FY\d{4}$/.test(y)),"Invalid or duplicate FY labels.");
      assert(["TY","BY"].includes(s.outputBasis) && Number.isInteger(s.baseYearFY),"Invalid output basis or base year.");
      const layers=s.layers||{};
      for(const field of ["sampling","seed","iterations","baseYearFY","outputBasis"]){
        row("meta."+field,s[field],meta[field],"",["meta.inputs.settings."+field],"Captured run setting.");
      }
      row("meta.units","USD",meta.units,"",["meta.units"],"Program money must be USD.");
      const {lineBase,factor}=calculate(model);
      const sourceLines=lines.slice(), reserved=new Set(lines.map(x=>x.id)), events=new Map();
      if(layers.riskReg){
        if(!Array.isArray(s.riskEvents)) missing("The discrete risk register is absent.");
        for(const event of s.riskEvents){
          const ref="meta.inputs.settings.riskEvents."+key(event.id);
          assert(["mitigated","untreated"].includes(event.activeCase),"Unknown risk case.");
          const c=event[event.activeCase], cost=expectedImpact(c)*c.probability;
          const share=total(event.allocations.map(a=>a.percent));
          row("risk."+key(event.id)+".allocation",100,share,"%",[ref],"Active allocation.",{},"",1e-8);
          const ids=new Set();
          for(const a of event.allocations){
            assert(typeof a.id==="string" && a.id && a.id.length<=256 && !ids.has(a.id),
              "Missing, duplicate or excessively long risk allocation ID.");
            ids.add(a.id);
            if(ids.size>2000 || sourceLines.length>=5000) unsupported("Too many event allocations.");
            assert(nonnegative(a.percent) && a.percent<=100,"Invalid event allocation.");
            if(!a.percent) continue;
            let id="risk/"+encodeURIComponent(event.id)+"/"+encodeURIComponent(a.id);
            while(reserved.has(id)) id+="~";
            reserved.add(id);
            const fy="FY"+a.fy;
            sourceLines.push({id,wbs:a.wbs,appn:a.appn,phasing:{type:"CUSTOM_FY",fy:{[fy]:100}}});
            events.set(id,{eventId:event.id,n:cost*a.percent/100,sources:new Set([ref,ref+".allocations."+key(a.id)])});
          }
        }
      }
      if(sourceLines.length*years.size>30000) unsupported("The line and fiscal inventory is too large.");
      const recorded=new Map((run.lines||[]).map(x=>[x.id,x]));
      assert(recorded.size===(run.lines||[]).length,"Duplicate line results.");
      row("lines.length",sourceLines.length,recorded.size,"lines",["meta.inputs.lines","lines"]);
      const groups=new Map(), appropriations=new Map(), eventMeans=new Map(), expected=[], means=[];
      let uncertain=false;
      function accumulate(buckets,id,mean,profile){
        if(!buckets.has(id)) buckets.set(id,{n:0,sum:0,fy:annualKeys.map(()=>0)});
        const g=buckets.get(id);
        g.n++;
        g.sum+=mean;
        g.fy.forEach((x,i)=>{g.fy[i]=x+profile[i];});
      }
      function collect(line,mean,profile){
        const {appn,wbs}=line;
        if(typeof wbs==="string" && wbs.length>512) unsupported("WBS code exceeds 512 characters.");
        const parts=String(wbs||"").split(".").map(p=>p.trim()).filter(Boolean);
        if(!parts.length) parts.push("UNASSIGNED");
        if(parts.length>40) unsupported("WBS depth exceeds 40 levels.");
        const keys=["TOTAL"];
        for(let i=1;i<=parts.length;i++) keys.push(parts.slice(0,i).join("."));
        for(const k of new Set(keys)) accumulate(groups,k,mean,profile);
        assert(/^\d{4}$/.test(appn),"A four-digit appropriation is required.");
        accumulate(appropriations,appn,mean,profile);
      }
      for(const line of sourceLines){
        const lineId=line.id, rec=recorded.get(lineId), event=events.get(lineId);
        const base=event || lineBase(line), src=base.sources;
        const loc={lineId}, prefix="lines."+key(lineId);
        const by=prefix+".pointBY";
        if(!rec) gap(prefix+".result","missing evidence","No retained result for this line.",src,loc);
        else row(prefix+".wbs",line.wbs||"UNASSIGNED",rec.wbs||"UNASSIGNED","WBS",src,"Line assignment.",loc);
        if(base.error) error(by,base.error,src,loc,rec?.pointBY,"USD BY");
        else if(!event){
          const trace=[...base.values].map(([name,n])=>name+" = "+n).join(", ");
          row(by,base.n,rec?.pointBY,"USD BY",src,line.baseMode==="FORMULA"?
            "Formula using deterministic inputs. "+trace:"Entered base amount.",loc);
        }
        if(!event && !String(line.boe?.source||"").trim()){
          gap(prefix+".source","missing evidence","No basis-of-estimate source recorded for this line.",
            ["meta.inputs.lines."+key(lineId)+".boe.source"],loc);
        }
        let w;
        try{
          if(line.fyDriver && base.error) throw base.error;
          w=weights(line,base);
          const missingYears=[...w.keys()].filter(y=>!years.has(y) && (w.get(y)!==0 || base.annual));
          if(missingYears.length) fail("Cost falls outside the recorded FY axis.");
        }catch(e){
          error(prefix+".phasing",e,src,loc);
          w=null;
        }
        const phased=[], amounts=[];
        for(const [i,fy] of annualKeys.entries()){
          const pos={lineId,fy}, point=prefix+"."+fy+".point";
          if(!w){
            phased.push(NaN); amounts.push(NaN);
            gap(point,"missing evidence","Phasing could not be reconstructed.",src,pos);
            continue;
          }
          const weight=w.get(fy)||0;
          const actualWeight=rec?.pointWeights?.[i];
          if(!w.has(fy)){
            if(!event && actualWeight!=null && actualWeight!==0)
              row(point,0,actualWeight,"fraction",src,"No amount scheduled for this year.",pos);
            else gap(point,"not applicable","Outside the point schedule.",src,pos);
            phased.push(0); amounts.push(0);
            continue;
          }
          const refs=new Set(src);
          try{
            if(!event){
              row(prefix+"."+fy+".weight",weight,actualWeight,"fraction",refs,
                base.annual ? "Annual formula share." : "Normalized FY weight.",pos,"",1e-12);
            }
            const explicitZero=weight===0 && !base.annual;
            const ratio=explicitZero ? 1 : factor(line,fy,refs);
            if(!event && !explicitZero && s.outputBasis==="TY"){
              row(prefix+"."+fy+".factor",ratio,rec?.pointFactors?.[i],"ratio",refs,
                line.inflRule==="OFF" ? "Escalation disabled." : "Spending-year index divided by base-year index.",pos,"",1e-12);
            }
            phased.push(ratio*weight);
            if(base.error){
              amounts.push(NaN);
              gap(point,"missing evidence","Check the base value first.",refs,pos);
            }else{
              const cost=(base.annual?.get(fy)??(base.n*weight))*ratio;
              amounts.push(cost);
              if(!event){
                const actual=number(rec?.pointBY)&&number(actualWeight)&&number(rec?.pointFactors?.[i])?
                  rec.pointBY*actualWeight*rec.pointFactors[i]:null;
                const note=explicitZero ? "Explicit zero allocation." :
                  (base.annual?"Annual formula":"Base × FY share")+" × "+ratio+" ("+line.appn+").";
                row(point,cost,actual,usd,refs,note,pos);
              }else{
                row(point,cost,null,usd,refs,"Probability-weighted event cost. The run retains the combined point and sampled allocations only.",pos);
              }
            }
          }catch(e){
            error(point,e,refs,pos);
            phased.push(NaN); amounts.push(NaN);
          }
        }
        expected.push(total(amounts));
        const mean=nonnegative(rec?.mean)?rec.mean:NaN;
        means.push(mean);
        const moving=layers.scheduleUnc && ["LABOR","SHIFT"].includes(line.scheduleEffect);
        const direct=Boolean(base.annual || moving);
        if(moving && w && s.scheduleCase?.probability>0 && s.outputBasis==="TY"){
          const {slipYears,extraYears}=s.scheduleCase;
          assert([slipYears,extraYears].every(x=>Number.isInteger(x) && x>=0 && x<=10),"Invalid schedule horizon.");
          const shifted=Array.from(w.keys()).filter(y=>base.annual || w.get(y)>0).map(y=>Number(y.slice(2))+slipYears);
          if(line.scheduleEffect==="LABOR" && shifted.length){
            const end=Math.max(...shifted);
            for(let j=1;j<=extraYears;j++) shifted.push(end+j);
          }
          for(const y of shifted){
            const fy="FY"+y, i=annualKeys.indexOf(fy), path=prefix+"."+fy+".scheduleFactor";
            const refs=new Set([...src,"meta.inputs.settings.scheduleCase"]);
            try{
              assert(i>=0,"The shifted year is absent from the annual evidence.");
              const ratio=factor(line,fy,refs);
              row(path,ratio,rec?.pointFactors?.[i],"ratio",refs,
                "Index ratio in the shifted or extended schedule.",{lineId,fy},"",1e-12);
            }catch(e){error(path,e,refs,{lineId,fy});}
          }
        }
        const scale=total(phased);
        const profile=annualKeys.map((fy,i)=>{
          if(direct) return nonnegative(rec?.fyMean?.[i])?rec.fyMean[i]:NaN;
          if(phased[i]===0) return 0;
          return scale>0 ? mean*(phased[i]/scale) : NaN;
        });
        const meanSum=total(profile);
        row(prefix+".mean",number(meanSum)?meanSum:null,rec?.mean,usd,[prefix+".mean",prefix+".fyMean"],
          direct ? "Sum of retained annual means." : "Reconciled using the line mean and fixed phasing.",loc);
        if(!event && (layers.costUnc && line.dist!=="DET" || layers.varUnc && line.baseMode==="FORMULA")) uncertain=true;
        gap(prefix+".percentiles","missing evidence",
          (rec?._approx?"Stride-sampled line percentiles. ":"")+"Individual line trials were not retained.",[prefix],loc);
        if(event) eventMeans.set(event.eventId,(eventMeans.get(event.eventId)??0)+mean);
        collect(line,mean,profile);
      }
      for(const [appn,g] of appropriations){
        const allocated=total(g.fy);
        row("appropriations."+appn+".mean",number(allocated)?allocated:null,g.sum,usd,
          ["meta.inputs.lines","lines"],"Sum of annual amounts compared with the sum of line means.");
      }
      for(const [id,amount] of eventMeans){
        const out=(meta.riskOutcomes||run.riskOutcomes||[]).find(e=>e.id===id);
        row("risk."+key(id)+".mean",number(amount)?amount:null,out?.meanOutput,usd,
          ["lines","meta.riskOutcomes."+key(id)],"Sum of event allocation means.");
      }
      const point=total(expected);
      row("summary.pe",number(point)?point:null,summary.pe,usd,["lines","meta.inputs.settings.riskEvents"],
        number(point)?"Original schedule plus probability-weighted fixed-year event costs.":"One or more line sources or index levels require review.");
      const sum=total(means);
      row("rollup.lines.mean",number(sum)?sum:null,summary.mean,usd,["lines","summary.mean"],"Sum of cost line and event allocation means.");
      if(!uncertain && !layers.scheduleUnc && !events.size && number(point)){
        row("rollup.fixed.mean",point,summary.mean,usd,["summary.pe","summary.mean"],"A deterministic run should have the same mean as its point estimate.");
      }
      const all=groups.get("TOTAL"), fySum=total(run.fy.mean||[]);
      row("rollup.fy.mean",number(fySum)?fySum:null,summary.mean,usd,["fy.mean","summary.mean"],"Sum of recorded annual means.");
      annualKeys.forEach((fy,i)=>{
        const x=all.fy[i], valid=number(x);
        row("fy."+fy+".mean",valid?x:null,run.fy.mean?.[i],usd,["lines","fy.mean"],
          valid?"Annual mean reconciled from phased line means.":"Line phasing or annual evidence is incomplete.",{fy});
        gap("fy."+fy+".p80","missing evidence","Annual trials were not retained. Marginal percentiles are never added.",["fy.p80"],{fy},run.fy.p80?.[i],usd);
      });
      const nodes=run.wbs?.model?.nodes||[], seen=new Set();
      if(nodes.length*annualKeys.length>50000) unsupported("This WBS exceeds the review size limit.");
      for(const [i,node] of nodes.entries()){
        const k=node.key, group=groups.get(k), path="wbs."+key(k), observed=run.wbs?.stats?.[i];
        if(typeof k!=="string" || k.length>512) unsupported("Invalid WBS key.");
        assert(!seen.has(k),"Duplicate WBS result.");
        seen.add(k);
        if(!group && node.nLines===0){
          gap(path+".mean","not applicable","Empty WBS element.",["wbs.model.nodes"]);
          continue;
        }
        const refs=["lines","wbs.model.nodes",path];
        row(path+".nLines",group?.n??0,node.nLines,"lines",refs);
        if(!group) continue;
        row(path+".mean",number(group.sum)?group.sum:null,observed?.mean,usd,refs,
          "Direct and descendant line means in "+k+".");
        annualKeys.forEach((fy,j)=>{
          const x=group.fy[j];
          row(path+"."+fy+".mean",number(x)?x:null,run.wbs?.byFy?.mean?.[i*annualKeys.length+j],
            usd,refs,"Rolled line means in "+k+".",{fy});
        });
        if(group.n===sourceLines.length){
          row(path+".p80",summary.p80,observed?.p80,usd,refs,"All lines belong to this node. Matches the program distribution.");
        }else{
          const q=run.wbs?.quantiles;
          const note=run.wbs?.approx?"Sampled "+q?.size+" of "+meta.iterations+" trials. ":"";
          gap(path+".percentiles","missing evidence",note+"Subgroup trial totals were not retained. Child percentiles cannot reconstruct them.",refs);
        }
      }
      for(const k of groups.keys()){
        if(!seen.has(k)) gap("wbs."+key(k)+".mean","missing evidence","Missing WBS result.",["lines","wbs.model.nodes"]);
      }
      for(const [layer,note] of [
        ["costUnc","Line distribution fits and draws"],
        ["varUnc","Input distributions and shared draws"],
        ["corr","Correlation structure and dependence"],
        ["riskReg","Event occurrence and sampled conditional impacts"],
        ["scheduleUnc","Shared schedule draws and extra duration"]
      ]){
        const active=Boolean(layers[layer]);
        gap("layers."+layer,active?"unsupported":"not applicable",
          active?note+" require independent method review.":"Layer disabled.",["meta.inputs.settings.layers."+layer]);
      }
    }
    try{
      statistics();
      financial();
      gap("assumptions","unsupported","Arithmetic cannot establish whether source estimates and assumptions are sound.",["meta.inputs"]);
      gap("rankDrivers","missing evidence","Paired draws were not retained. Association alone does not establish cause.",["rankDrivers","rankMeta"]);
      gap("convergence","missing evidence","Sorted totals lack the original trial order for convergence checkpoints.",["conv"]);
      gap("sampling","unsupported","A check against retained trials does not independently validate the random generator.",["meta.sampling","meta.seed"]);
    }catch(e){
      rows.push({path:"inventory",status:e.status||"fail",expected:null,observed:null,units:"",tolerance:0,
        sources:["meta.inputs"],severity:"error",note:"Incomplete inventory. "+e.message});
    }
    return rows;
  }
  return Object.freeze({version:1,key,check,coverage});
})();
