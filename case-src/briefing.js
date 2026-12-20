// Native PowerPoint output for the standalone workbench. No external templates,
// office automation, remote resources or third-party runtime. Export accepts
// only the allowlisted aggregate slide plan, never a scenario or raw trials.
const caseBriefing = (() => {
  const encoder = new TextEncoder();
  const digest = async data => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
    data instanceof Uint8Array ? data : encoder.encode(stableModelJSON(data)))),b=>b.toString(16).padStart(2,"0")).join("");
  const type = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  const template = "CASE Review / 1";
  const clean = s => String(s).toWellFormed().replace(/[\u0000-\u0008\u000b-\u001f\u007f\ufffe\uffff]/g,"");
  const xml = s => clean(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const heading = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = "http://schemas.openxmlformats.org/";
  const office = ns+"officeDocument/2006/relationships";
  const drawing = ns+"drawingml/2006/main";
  const pns = ' xmlns:p="'+ns+'presentationml/2006/main" xmlns:a="'+drawing+'" xmlns:r="'+office+'"';
  const sns = ' xmlns="'+ns+'spreadsheetml/2006/main" xmlns:r="'+office+'"';
  const cn = ns+"drawingml/2006/chart";
  const otype="application/vnd.openxmlformats-officedocument.";
  const ct={ppt:otype+"presentationml.",xl:otype+"spreadsheetml."};

  // ZIP 2.0 stored entries only. Stable order and DOS epoch make exact bytes
  // reproducible across repeated downloads of the same revision.
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
    return n;
  });
  function zip(parts){
    const data=[],directory=[];
    let offset=0,size=0;
    for(const [name,part] of Object.entries(parts)){
      const file=encoder.encode(name), bytes=typeof part==="string"?encoder.encode(heading+part):part;
      let crc=0xffffffff;
      for(const byte of bytes) crc=(crc>>>8)^crcTable[(crc^byte)&255];
      const local=new Uint8Array(30), view=new DataView(local.buffer);
      view.setUint32(0,0x04034b50,true);view.setUint16(4,20,true);view.setUint16(12,33,true);
      view.setUint32(14,~crc,true);view.setUint32(18,bytes.length,true);view.setUint32(22,bytes.length,true);view.setUint16(26,file.length,true);
      const central=new Uint8Array(46), cv=new DataView(central.buffer);
      cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);central.set(local.subarray(4),6);cv.setUint32(42,offset,true);
      data.push(local,file,bytes);directory.push(central,file);
      offset+=local.length+file.length+bytes.length;
      size+=central.length+file.length;
    }
    const end=new Uint8Array(22), dv=new DataView(end.buffer);
    dv.setUint32(0,0x06054b50,true);dv.setUint16(8,directory.length/2,true);dv.setUint16(10,directory.length/2,true);
    dv.setUint32(12,size,true);dv.setUint32(16,offset,true);
    const out=new Uint8Array(offset+size+end.length);
    let i=0;
    for(const part of [...data,...directory,end]){out.set(part,i);i+=part.length;}
    return out;
  }
  function rel(...pairs){
    return '<Relationships xmlns="'+ns+'package/2006/relationships">'+pairs.map(([kind,target],i)=>
      '<Relationship Id="rId'+(i+1)+'" Type="'+office+'/'+kind+'" Target="'+target+'"/>').join("")+'</Relationships>';
  }
  function pack(files,types){
    files["[Content_Types].xml"]='<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
      Object.entries(types).map(([name,kind])=>'<Override PartName="/'+name+'" ContentType="'+kind+'"/>').join("")+'</Types>';
    return zip(files);
  }
  function workbook({axis,points}){
    // Workbook text is fixed by CASE or validated fiscal labels. All data cells
    // are literal numbers. Never carry an input expression into the workbook.
    const rows=[["Period",axis],...points].map(([a,b],i)=>{
      const n=i+1;
      const text=(col,v)=>'<c r="'+col+n+'" t="inlineStr"><is><t>'+xml(v)+'</t></is></c>';
      return '<row r="'+n+'">'+text("A",a)+(i===0?text("B",b):'<c r="B'+n+'"><v>'+b+'</v></c>')+'</row>';
    });
    return pack({
      "_rels/.rels":rel(["officeDocument","xl/workbook.xml"]),
      "xl/workbook.xml":'<workbook'+sns+'><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>',
      "xl/_rels/workbook.xml.rels":rel(["worksheet","worksheets/sheet1.xml"]),
      "xl/worksheets/sheet1.xml":'<worksheet'+sns+'><cols><col min="1" max="2" width="26" customWidth="1"/></cols><sheetData>'+rows.join("")+'</sheetData></worksheet>'
    },{"xl/workbook.xml":ct.xl+"sheet.main+xml","xl/worksheets/sheet1.xml":ct.xl+"worksheet+xml"});
  }
  const fill=color=>'<a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill>';
  const font=(pt,color,bold=false)=>'<a:rPr lang="en-US" sz="'+Math.round(100*pt)+'" b="'+Number(bold)+'">'+fill(color)+'<a:latin typeface="Calibri"/></a:rPr>';
  const axisText='<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200">'+fill("264355")+'</a:defRPr></a:pPr></a:p></c:txPr>';
  function chart({points,axis}){
    function ref(idx,kind,col){
      return '<c:'+kind+'Ref><c:f>Data!$'+col+'$2:$'+col+'$'+(points.length+1)+'</c:f><c:'+kind+'Cache>'+
        (idx?'<c:formatCode>General</c:formatCode>':'')+'<c:ptCount val="'+points.length+'"/>'+
        points.map((pair,i)=>'<c:pt idx="'+i+'"><c:v>'+xml(pair[idx])+'</c:v></c:pt>').join("")+'</c:'+kind+'Cache></c:'+kind+'Ref>';
    }
    const counts=axis==="Trials";
    return '<c:chartSpace xmlns:c="'+cn+'" xmlns:a="'+drawing+'" xmlns:r="'+office+'"><c:lang val="en-US"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>'+
      '<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>'+xml(axis)+'</c:v></c:tx>'+
      '<c:spPr>'+fill("00796B")+'<a:ln><a:noFill/></a:ln></c:spPr><c:cat>'+ref(0,"str","A")+'</c:cat><c:val>'+ref(1,"num","B")+'</c:val></c:ser>'+
      '<c:gapWidth val="50"/><c:axId val="101"/><c:axId val="102"/></c:barChart>'+
      '<c:catAx><c:axId val="101"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:tickLblPos val="low"/>'+
      axisText+'<c:crossAx val="102"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:tickLblSkip val="1"/></c:catAx>'+
      '<c:valAx><c:axId val="102"/><c:scaling><c:orientation val="minMax"/>'+(points.every(p=>p[1]>=0)?'<c:min val="0"/>':'')+'</c:scaling><c:delete val="0"/><c:axPos val="l"/>'+
      '<c:majorGridlines><c:spPr><a:ln>'+fill("D4E0E4")+'</a:ln></c:spPr></c:majorGridlines>'+
      '<c:numFmt formatCode="'+(counts?"#,##0":"#,##0.00")+'" sourceLinked="0"/><c:tickLblPos val="nextTo"/>'+axisText+
      '<c:crossAx val="101"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx></c:plotArea><c:plotVisOnly val="1"/></c:chart>'+
      '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>';
  }

  // Geometry uses points on a 960 × 540 page. The table layouts are bounded to
  // six body rows. Long annual profiles paginate rather than drop fiscal years.
  const pt=n=>Math.round(n*12700);
  const frame=(x,y,w,h)=>'<a:off x="'+pt(x)+'" y="'+pt(y)+'"/><a:ext cx="'+pt(w)+'" cy="'+pt(h)+'"/>';
  const group='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
  const para=(text,size,color,bold,align="l")=>'<a:p><a:pPr algn="'+align+'"/><a:r>'+font(size,color,bold)+'<a:t>'+xml(text)+'</a:t></a:r></a:p>';
  function box(id,name,x,y,w,h,text,size,color,bold=false,notes=false){
    return '<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="'+name+'"/><p:cNvSpPr txBox="1"/><p:nvPr>'+
      (notes?'<p:ph type="body" idx="1"/>':'')+'</p:nvPr></p:nvSpPr><p:spPr><a:xfrm>'+frame(x,y,w,h)+
      '</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody>'+
      '<a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/>'+
      text.split("\n").map(s=>para(s,size,color,bold)).join("")+'</p:txBody></p:sp>';
  }
  function graphic(name,uri,content,height){
    return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="6" name="'+name+'"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>'+
      '<p:xfrm>'+frame(42,147,876,height)+'</p:xfrm><a:graphic><a:graphicData uri="'+uri+'">'+content+'</a:graphicData></a:graphic></p:graphicFrame>';
  }
  function table(rows){
    const widths=rows[0].length===4?[189,229,229,229]:[280,295,301];
    const height=Math.min(52,Math.floor(266/rows.length));
    const body=rows.map((row,i)=>'<a:tr h="'+pt(height)+'">'+row.map((v,j)=>
      '<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>'+para(v,i?15:13,!i?"FFFFFF":j===1?"006958":"153444",!i||j===1,j===0?"l":"r")+
      '</a:txBody><a:tcPr marL="152400" marR="152400" anchor="ctr">'+fill(!i?"123646":i%2?"E8F2F3":"F4F8FA")+'</a:tcPr></a:tc>'
    ).join("")+'</a:tr>').join("");
    return graphic("Estimate",ns+"drawingml/2006/table",'<a:tbl><a:tblPr/><a:tblGrid>'+widths.map(w=>'<a:gridCol w="'+pt(w)+'"/>').join("")+'</a:tblGrid>'+body+'</a:tbl>',height*rows.length);
  }
  const themeColors={dk1:"102B3B",lt1:"FFFFFF",dk2:"264355",lt2:"EAF2F4",accent1:"00796B",accent2:"65518C",accent3:"386981",accent4:"B26A10",accent5:"54A99C",accent6:"78A0B5",hlink:"005F8B",folHlink:"65518C"};
  const scheme='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const family='<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/>';
  const theme='<a:theme xmlns:a="'+drawing+'" name="CASE"><a:themeElements><a:clrScheme name="CASE">'+
    Object.entries(themeColors).map(([k,v])=>'<a:'+k+'><a:srgbClr val="'+v+'"/></a:'+k+'>').join("")+'</a:clrScheme>'+
    '<a:fontScheme name="CASE"><a:majorFont>'+family+'</a:majorFont><a:minorFont>'+family+'</a:minorFont></a:fontScheme>'+
    '<a:fmtScheme name="CASE"><a:fillStyleLst>'+scheme.repeat(3)+'</a:fillStyleLst><a:lnStyleLst>'+
    ('<a:ln w="12700">'+scheme+'</a:ln>').repeat(3)+'</a:lnStyleLst><a:effectStyleLst>'+('<a:effectStyle><a:effectLst/></a:effectStyle>').repeat(3)+
    '</a:effectStyleLst><a:bgFillStyleLst>'+scheme.repeat(3)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
  function render(plan){
    const files={},types={};
    const add=(path,kind,body)=>{files["ppt/"+path]=body;types["ppt/"+path]=kind;};
    const part=(p,kind,data)=>add(p+".xml",ct.ppt+kind+"+xml",data);
    const prs=[["slideMaster","slideMasters/slideMaster1.xml"]];
    const tree=body=>'<p:cSld><p:spTree>'+group+body+'</p:spTree></p:cSld>';
    const map='<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" '+Object.keys(themeColors).slice(4).map(k=>k+'="'+k+'"').join(" ")+'/>';
    files["_rels/.rels"]=rel(["officeDocument","ppt/presentation.xml"]);
    add("theme/theme1.xml",otype+"theme+xml",theme);
    part("slideMasters/slideMaster1","slideMaster",'<p:sldMaster'+pns+'>'+tree("")+map+'<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>');
    files["ppt/slideMasters/_rels/slideMaster1.xml.rels"]=rel(["slideLayout","../slideLayouts/slideLayout1.xml"],["theme","../theme/theme1.xml"]);
    part("slideLayouts/slideLayout1","slideLayout",'<p:sldLayout'+pns+' type="blank" preserve="1">'+tree("")+'</p:sldLayout>');
    files["ppt/slideLayouts/_rels/slideLayout1.xml.rels"]=rel(["slideMaster","../slideMasters/slideMaster1.xml"]);
    if(plan.notes){
      prs.push(["notesMaster","notesMasters/notesMaster1.xml"]);
      // PowerPoint requires a separate theme part for the notes master.
      add("theme/theme2.xml",otype+"theme+xml",theme);
      part("notesMasters/notesMaster1","notesMaster",'<p:notesMaster'+pns+'>'+tree(box(2,"Notes",24,308,492,385,"",12,"153444",false,true))+map+'<p:notesStyle><a:lvl1pPr><a:defRPr sz="1200"/></a:lvl1pPr></p:notesStyle></p:notesMaster>');
      files["ppt/notesMasters/_rels/notesMaster1.xml.rels"]=rel(["theme","../theme/theme2.xml"]);
    }
    const ids=[];
    plan.slides.forEach((slide,i)=>{
      const n=i+1,links=[["slideLayout","../slideLayouts/slideLayout1.xml"]];
      prs.push(["slide","slides/slide"+n+".xml"]);
      ids.push('<p:sldId id="'+(256+i)+'" r:id="rId'+prs.length+'"/>');
      const body=[
        box(2,"Source",42,21,876,21,slide.eyebrow,13,"006958",true),
        box(3,"Title",42,44,876,45,slide.title,30,"102B3B",true),
        box(4,"Finding",42,88,876,44,slide.finding,17,"264355"),
        box(5,"Qualification",42,419,876,45,slide.caution,13,"264355"),
        box(7,"Run reference",42,474,876,24,slide.source,11,"315465"),
        box(8,"Review reference",42,496,876,22,slide.reference,11,"006958",true)
      ];
      if(slide.chart){
        links.push(["chart","../charts/chart"+n+".xml"]);
        body.push(graphic("Aggregate data",cn,'<c:chart xmlns:c="'+cn+'" r:id="rId2"/>',265));
        add("charts/chart"+n+".xml",otype+"drawingml.chart+xml",chart(slide.chart));
        add("embeddings/aggregate"+n+".xlsx",ct.xl+"sheet",workbook(slide.chart));
        files["ppt/charts/_rels/chart"+n+".xml.rels"]=rel(["package","../embeddings/aggregate"+n+".xlsx"]);
      }else body.push(table(slide.rows));
      if(slide.notes){
        links.push(["notesSlide","../notesSlides/notesSlide"+n+".xml"]);
        part("notesSlides/notesSlide"+n,"notesSlide",'<p:notes'+pns+'>'+tree(box(2,"Notes",24,308,492,385,slide.notes,12,"153444",false,true))+'</p:notes>');
        files["ppt/notesSlides/_rels/notesSlide"+n+".xml.rels"]=rel(["slide","../slides/slide"+n+".xml"],["notesMaster","../notesMasters/notesMaster1.xml"]);
      }
      part("slides/slide"+n,"slide",'<p:sld'+pns+'>'+tree(body.join(""))+'</p:sld>');
      files["ppt/slides/_rels/slide"+n+".xml.rels"]=rel(...links);
    });
    part("presentation","presentation.main",'<p:presentation'+pns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>'+
      (plan.notes?'<p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst>':'')+'<p:sldIdLst>'+ids.join("")+
      '</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
    files["ppt/_rels/presentation.xml.rels"]=rel(...prs);
    return pack(files,types);
  }


  const num = n=>n.toLocaleString("en-US");
  const usd = n=>n.toLocaleString("en-US",{style:"currency",currency:"USD"});
  const percent = n=>(n*100).toLocaleString("en-US",{maximumFractionDigits:10})+"%";
  const stats=[["pe","Point estimate","Deterministic model"],["mean","Mean","Trial average"],["p50","P50","Median cost"],["p80","P80","Reported percentile"],["p90","P90","Reported percentile"]];
  const controlOpts={audience:["Leadership","Analyst review"],disclosure:["Summary only","Analyst text and notes"]};
  function validateOptions(opts){
    if(!opts || Object.entries(controlOpts).some(([k,all])=>!all.includes(opts[k])) ||
       ["fiscal","distribution","floor"].some(k=>typeof opts[k]!=="boolean") ||
       typeof opts.comment!=="string" || opts.comment.length>80 || typeof opts.notes!=="string" || opts.notes.length>800 ||
       typeof opts.baseline!=="string" || (opts.baseline && !/^[a-f0-9]{64}$/.test(opts.baseline))) throw Error("Invalid briefing settings.");
    const {audience,disclosure,fiscal,distribution,floor,baseline}=opts;
    const expanded=disclosure===controlOpts.disclosure[1];
    return {audience,disclosure,fiscal,distribution,floor,baseline,comment:expanded?clean(opts.comment).trim():"",notes:expanded?clean(opts.notes).trim():""};
  }
  function inspect(record){
    const {run,decision:d}=record;
    const {meta:m,summary,fy,totals}=run;
    if(!/^[a-zA-Z0-9_-]{1,48}$/.test(m.runId) || !["BY","TY"].includes(m.outputBasis) || !["MC","LHS"].includes(m.sampling) ||
       !Number.isInteger(m.baseYearFY) || !Number.isSafeInteger(m.seed) || m.units!=="USD" ||
       !Array.isArray(totals) || totals.length!==m.iterations || !totals.length || !totals.every(Number.isFinite) ||
       stats.some(([key])=>!Number.isFinite(summary[key])) || fy.mean.length!==fy.keys.length || !fy.mean.every(Number.isFinite) ||
       fy.keys.length>600 || !fy.keys.every(k=>/^FY\d{4}$/.test(k))) throw Error("This briefing needs a complete CASE run with standard fiscal labels, USD and retained trials.");
    const cov=caseVerify.coverage(totals,d.budget,d.target,d.increment);
    const checks=caseVerify.check(run,d);
    const paths=new Map(checks.map(check=>[check.path,check.status]));
    const failures=checks.filter(c=>c.status==="fail" || ["error","critical","block"].includes(c.severity)).length;
    const gaps=checks.filter(c=>c.status==="unsupported" || c.status==="missing evidence").length;
    return {record,cov,failures,gaps,status:path=>paths.get(path)||"missing evidence"};
  }
  function assemble(current,base,settings){
    const opts=validateOptions(settings), {record,cov:c}=current;
    const {run,decision:d,id}=record, {meta:m,summary:s,totals,fy}=run;
    const n=totals.length, notes=opts.disclosure===controlOpts.disclosure[1], slides=[], claims=[];
    const count=num(c.count)+" of "+num(n);
    const finding=usd(d.budget)+" covers "+count+" trials and "+(c.met?"meets":"misses")+" the "+percent(d.target)+" target.";
    const source="Run "+m.runId+"    /    "+num(n)+" "+m.sampling+" trials    /    Seed "+m.seed+"    /    "+m.outputBasis+" USD, base FY"+m.baseYearFY;
    const issues=current.failures+(base?.failures||0),gaps=current.gaps+(base?.gaps||0);
    const blocks=[];
    if(issues) blocks.push(num(issues)+" failed or critical checks");
    const flag=issues?"Check failures":gaps?"Partial checks":"Review assumptions";
    const add=slide=>slides.push({
      eyebrow:"CASE     /     "+opts.audience.toUpperCase()+"     /     "+String(slides.length+1).padStart(2,"0"),source,
      reference:"Review "+id.slice(0,16)+"    /    "+slide.id+"    /    "+flag+"    /    Synthetic exercise", ...slide,
      notes:notes?[slide.note,source,"Review "+id,...(slides.length===0&&opts.notes?[opts.notes]:[])].join("\n"):""
    });
    const claim=(key,field,value,units,display,method,owner=current,status=owner.status(field),critical=true)=>{
      if(critical && status!=="pass")blocks.push(key+" lacks a passing check");
      claims.push({id:key,record:owner.record.id,origin:"computed",field,value,units,display,method,status,
        denominator:owner.record.run.totals.length,rounding:units==="USD"?"Nearest cent":"Exact",review:"Bound to revision disposition"});
    };
    const summaryRows=stats.map(([key,label,method])=>{
      const field="summary."+key, display=usd(s[key]),status=current.status(field);
      claim("S."+key,field,s[key],"USD",display,method,current,status);
      return [label,display,key==="pe"&&status!=="pass"?"Requires source review":method];
    });
    claim("S.covered","decision.coverage",c.count,"trials",count,"Program totals at or below the selected budget");
    if(opts.comment || opts.notes) claims.push({id:"S.analyst",origin:"analyst",field:"manual",record:id,
      display:[opts.comment,opts.notes].filter(Boolean).join("\n"),status:"Expert review required",review:"Bound to revision disposition"});
    const warning=issues?num(issues)+" checks require correction. ":gaps?num(gaps)+" checks lack evidence or support. ":"";
    const budgetSource=d.budgetSource==="floor"?"CASE selected the minimum budget. ":d.budgetSource==="limit"?"The minimum exceeds the supported range. ":"The analyst set the budget. ";
    add({id:"S",title:"Program cost estimate",finding,rows:[["Measure",m.outputBasis+" USD","Interpretation"],...summaryRows],
      caution:[opts.comment?"Analyst view • "+opts.comment:"",warning+budgetSource+"Review input sources and sampling assumptions."].filter(Boolean).join("\n"),
      note:"The point estimate uses the deterministic calculation. The mean uses all trials. Reported percentiles use the rounded rank on sorted program costs."});
    if(opts.fiscal){
      const keys=fy.keys;
      if(!keys.length) throw Error("Annual evidence is missing. Deselect annual profile to export the remaining slides.");
      for(let i=0;i<keys.length;i+=12){
        const page=1+i/12, selected=keys.slice(i,i+12);
        const points=selected.map((key,j)=>{
          const v=fy.mean[i+j], path="fy."+key+".mean";
          claim("F."+key,path,v,"USD",usd(v),"Annual mean");
          return [key,Number(v.toFixed(2))];
        });
        add({id:"F"+page,title:"Annual mean cost"+(keys.length>12?"   /   "+page+" of "+Math.ceil(keys.length/12):""),
          finding:"Mean spending in "+m.outputBasis+" USD for each reported fiscal year.",chart:{axis:m.outputBasis+" USD",points},
          caution:"The chart omits fiscal years without a reported mean. Annual means do not establish joint funding confidence.",
          note:"The workbook holds only the reported annual means rounded to cents. Review the phasing and indices against the frozen record."});
      }
    }
    if(opts.distribution){
      const sorted=Array.from(totals).sort((a,b)=>a-b);
      const low=sorted[0],high=sorted[n-1],step=Math.max(.01,10**Math.floor(Math.log10(Math.max(.01,(high-low)/6))));
      const start=Math.floor(low/step)*step, width=Math.max(1,Math.ceil((high-start)/step/7))*step;
      const millions=Math.max(Math.abs(low),Math.abs(high))>=1e6 && width>=10000;
      const axis=millions?"USD millions":"USD", scale=millions?1e6:1;
      const points=[],bounds=[];
      let index=0;
      for(let i=1;i<=8 && index<n;i++){
        const edge=high===low&&Number(high.toFixed(2))===high?high:Number((start+i*width).toFixed(2));
        while(index<n&&sorted[index]<=edge) index++;
        points.push([num(Number((edge/scale).toFixed(2))),index]);
        bounds.push([edge,index]);
      }
      if(index!==n) throw Error("The cost distribution could not be grouped safely. Deselect that chart to continue.");
      const confirmed=bounds.every(([edge,k])=>totals.reduce((sum,v)=>sum+Number(v<=edge),0)===k);
      claim("D.counts","totals",bounds,"USD and covered trials",JSON.stringify(points),"Cumulative counts at upper bounds",current,confirmed?"pass":"fail");
      add({id:"D",title:"Cumulative cost distribution",finding:"Number of trials at or below each funding level in "+m.outputBasis+" "+axis+".",chart:{axis:"Trials",points},
        caution:"Each bar counts covered trials out of "+num(n)+". The levels group results for this chart. Use the exact budget test for a funding decision.",
        note:"Bars show cumulative counts. The embedded workbook contains grouped thresholds and totals only."});
    }
    if(opts.floor){
      if(c.minimum===null)throw Error("The threshold exceeds the supported budget range. Deselect funding threshold to continue.");
      claim("T.minimum","decision.minimum",c.minimum,"USD",usd(c.minimum),"First permitted budget meeting the target");
      const rows=[["Budget test",m.outputBasis+" USD","Covered trials"],["Tested budget",usd(d.budget),count],
        ["First passing budget",usd(c.minimum),num(c.at)+" of "+num(n)]];
      if(c.previous!==null){
        rows.push(["One step below",usd(c.previous),num(c.below)+" of "+num(n)]);
        claim("T.previous","decision.previous",c.previous,"USD",usd(c.previous),"Previous permitted budget");
      }
      add({id:"T",title:"Funding threshold",finding:"At least "+num(c.required)+" of "+num(n)+" trials must fit the budget to meet "+percent(d.target)+" coverage.",rows,
        caution:"The permitted increment is "+usd(d.increment)+". "+(c.previous===null?"Zero is the lowest allowed budget. ":"")+"A rounded percentile can miss a strict coverage target.",
        note:"Sort the costs, find the first rank meeting the target and round the cost up to the permitted increment. Check the counts on both sides."});
    }
    if(base){
      const other=base.record.run, a=other.meta, pair=runComparisonData(other,run,d.budget);
      if(!pair.comparable)throw Error("Select a baseline with the same units, dollar basis, base FY and statistical method.");
      const rows=stats.map(([key,label,method])=>{
        const v=other.summary[key], path="summary."+key;
        claim("B."+key,path,v,"USD",usd(v),method,base);
        return [label,usd(v),usd(s[key]),usd(s[key]-v)];
      });
      const b=caseVerify.coverage(other.totals,d.budget,d.target,d.increment);
      const confirmed=b.count===other.totals.filter(v=>v<=d.budget).length;
      claim("B.covered","totals",b.count,"trials",num(b.count),"Baseline under candidate budget",base,confirmed?"pass":"fail");
      rows.push(["Trials within budget",num(b.count)+" of "+num(a.iterations),count,"At "+usd(d.budget)]);
      const different=["iterations","seed","sampling"].some(k=>m[k]!==a[k]);
      add({id:"B",title:"Change from baseline",finding:"Baseline run "+a.runId+"    /    "+num(a.iterations)+" "+a.sampling+" trials    /    Seed "+a.seed,
        rows:[["Measure","Baseline","Candidate","Change in USD"],...rows],
        caution:"Baseline review "+base.record.id.slice(0,16)+". "+(different?"Sampling settings differ. ":"")+num(pair.changes.length)+" input difference"+(pair.changes.length===1?"":"s")+". The comparison does not establish cause.",
        note:"Changes equal candidate minus baseline. All costs use the same dollar basis and base fiscal year. Coverage uses the candidate budget."});
    }
    return {template,record:id,options:opts,notes,claims,slides,blocks:[...new Set(blocks)],gaps};
  }

  const markup=`
    <header>
      <div><h2 id="caseBriefTitle">PowerPoint briefing</h2><p id="cbRun"></p></div>
      <button id="cbClose" autofocus>Close</button>
    </header>
    <div class="cb-body">
      <div class="cb-tools">
        <h3>Contents</h3>
        <label>Audience<select id="cbAudience"><option>Leadership</option><option>Analyst review</option></select></label>
        <label>Disclosure<select id="cbDisclosure"><option>Summary only</option><option>Analyst text and notes</option></select></label>
        <p id="cbPrivacy">Aggregate results, settings, source IDs and chart workbooks. No model, raw trials, names or speaker notes.</p>
        <div id="cbWriting" hidden>
          <label>Analyst view on slide 1<textarea id="cbComment" maxlength="80" rows="2"></textarea></label>
          <label>Additional speaker notes for slide 1<textarea id="cbNotes" maxlength="800" rows="4"></textarea></label>
        </div>
        <fieldset>
          <legend>Slides</legend>
          <label><input type="checkbox" checked disabled>Program cost estimate</label>
          <label><input id="cbFiscal" type="checkbox" checked>Annual profile</label>
          <label><input id="cbDistribution" type="checkbox" checked>Cost distribution</label>
          <label><input id="cbFloor" type="checkbox" checked>Funding threshold</label>
        </fieldset>
        <label>Compare with a baseline<select id="cbBaseline"><option value="">No comparison</option></select></label>
        <p>Only records with matching dollars and methods are available. Comparisons use the selected run’s budget.</p>
      </div>
      <div class="cb-main">
        <div class="cb-nav"><button id="cbPrev" aria-label="Previous slide">Previous</button><span id="cbIndex" aria-live="polite"></span><button id="cbNext" aria-label="Next slide">Next</button></div>
        <div id="cbPreview" aria-label="Slide content preview"></div>
        <p id="cbLimits"></p>
        <details><summary>Check sources and exported data</summary>
          <p>Each claim references the frozen review ID and field. The workbook for each chart contains only its displayed series. Review the fiscal basis, support for assumptions and any analyst wording.</p>
          <div id="cbClaims" role="region" aria-label="Claim sources" tabindex="0"></div>
        </details>
        <details id="cbReview"><summary>Simulate expert review</summary>
          <p>This rehearsal has no identity check or release authority. Keep the detached JSON file with your PowerPoint. It includes claim values at full precision, review comments and any selected notes. Revisions in this window disappear when closed.</p>
          <div id="cbHistory"></div>
          <label>Review reason or requested change<textarea id="cbReason" rows="2" maxlength="400" placeholder="Explain the decision for this revision."></textarea></label>
          <div class="cb-actions"><button id="cbRequest">Request review</button><button id="cbReject">Request changes</button><button id="cbSign">Mark reviewed</button></div>
          <label id="cbAttest"><input type="checkbox" id="cbAccept">I checked the sources, limitations, wording and notes for these slides.</label>
        </details>
        <details id="cbRecover"><summary>Compare revisions or verify a PowerPoint</summary>
          <p>Load a local review file to compare claim values and text. Reopen requires the same frozen record. A matching digest establishes file integrity only.</p>
          <label>Detached review (.json)<input type="file" accept=".json" id="cbManifestFile"></label>
          <label>Saved revision<select id="cbRevisions"><option value="">Choose a revision</option></select></label>
          <div id="cbDifference" role="region" aria-label="Revision differences" tabindex="0"></div>
          <button id="cbRestore" disabled>Reopen selected revision</button>
          <label>Compare a PowerPoint to the active revision<input type="file" accept=".pptx" id="cbVerifyFile"></label>
          <p id="cbVerified" role="status"></p>
        </details>
      </div>
    </div>
    <footer>
      <div><strong id="cbState"></strong><div id="cbStatus" role="status"></div></div>
      <div class="cb-actions"><button id="cbSave">Save review JSON</button><button class="primary" id="cbExport">Download PowerPoint</button></div>
    </footer>`;


  function node(tag,text){
    const el=document.createElement(tag);
    el.textContent=text;
    return el;
  }
  function preview(host,slide){
    host.replaceChildren(node("strong",slide.eyebrow),node("h3",slide.title),node("p",slide.finding));
    const grid=document.createElement("table"),body=document.createElement("tbody"),head=document.createElement("thead");
    const rows=slide.chart?[[slide.chart.axis==="Trials"?"Budget":"Fiscal year",slide.chart.axis],...slide.chart.points]:slide.rows;
    for(const [i,row] of rows.entries()){
      const tr=document.createElement("tr");
      for(const [j,v] of row.entries()){
        const cell=node(!i || !j?"th":"td",typeof v==="number"?num(v):v);
        if(!i || !j)cell.scope=i?"row":"col";
        if(slide.chart&&j===1&&i){
          const peak=Math.max(...slide.chart.points.map(p=>Math.abs(p[1])),1);
          cell.style.setProperty("--cbBar",Math.abs(v)/peak*100+"%");
          cell.className="cb-series";
        }
        tr.append(cell);
      }
      (i?body:head).append(tr);
    }
    grid.append(head,body);
    const scroll=document.createElement("div");
    scroll.tabIndex=0;
    scroll.setAttribute("role","region");
    scroll.setAttribute("aria-label","Slide data");
    scroll.append(grid);
    host.append(scroll,node("p",slide.caution),node("small",slide.source),node("small",slide.reference));
    if(slide.notes)host.append(node("h4","Speaker notes"),node("p",slide.notes));
  }
  function comparePlans(before,after){
    const changes=[];
    if(before.record!==after.record)changes.push("Different source record or budget decision.");
    if(before.options.baseline!==after.options.baseline)changes.push("Baseline selection changed.");
    for(const key of ["template","notes","blocks","gaps"])if(stableModelJSON(before[key])!==stableModelJSON(after[key]))changes.push("Changed "+key+".");
    for(const list of ["claims","slides"]){
      const a=new Map(before[list].map(c=>[c.id,c])), b=new Map(after[list].map(c=>[c.id,c]));
      for(const id of new Set([...a.keys(),...b.keys()])){
        const u=a.get(id),v=b.get(id);
        if(!u||!v){changes.push((u?"Removed ":"Added ")+id+".");continue;}
        const fields=[...new Set([...Object.keys(u),...Object.keys(v)])].filter(k=>stableModelJSON(u[k])!==stableModelJSON(v[k]));
        if(!fields.length)continue;
        const detail=list==="claims"&&u.display!==v.display?" • "+u.display+" → "+v.display:"";
        changes.push(id+" changed "+fields.join(", ")+detail);
      }
    }
    return changes;
  }

  function open(record,opener){
    if(document.getElementById("caseBriefDialog"))return;
    const panel=document.createElement("dialog");
    panel.id="caseBriefDialog";panel.setAttribute("aria-labelledby","caseBriefTitle");panel.innerHTML=markup;
    document.body.append(panel);
    const el=k=>panel.querySelector("#cb"+k), status=message=>{el("Status").textContent=message;};
    const cached=new Map(),records=new Map(),versions=new Map();
    const options=()=>validateOptions({audience:el("Audience").value,disclosure:el("Disclosure").value,
      baseline:el("Baseline").value,fiscal:el("Fiscal").checked,distribution:el("Distribution").checked,
      floor:el("Floor").checked,comment:el("Comment").value,notes:el("Notes").value});
    const inspectOnce=r=>{
      if(!cached.has(r.id))cached.set(r.id,inspect(r));
      return cached.get(r.id);
    };
    let slide=0, revision=null, timer, seq=0;
    const download=(bytes,mime,extension)=>{
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([bytes],{type:mime}));
      a.download="CASE-"+revision.content.slice(0,12)+"-"+revision.state.replace(/ /g,"-")+extension;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    };
    const saveVersion=v=>{
      if(!v)return;
      const same=[...versions.entries()].find(([,a])=>a.content===v.content && stableModelJSON(a.history)===stableModelJSON(v.history));
      if(same)return same[0];
      const key=String(versions.size+1);
      el("Revisions").add(new Option(key+" · "+v.content.slice(0,12)+" · "+v.state,key));
      versions.set(key,v);
      return key;
    };
    const showSlide=()=>{
      const slides=revision?.plan.slides;
      if(!slides)return;
      slide=Math.min(Math.max(slide,0),slides.length-1);
      el("Index").textContent="Slide "+(slide+1)+" of "+slides.length;
      el("Prev").disabled=!slide;el("Next").disabled=slide===slides.length-1;
      preview(el("Preview"),slides[slide]);
    };
    const compare=()=>{
      const selected=versions.get(el("Revisions").value);
      el("Restore").disabled=!selected || selected.plan.record!==record.id || (!!selected.plan.options.baseline&&!records.has(selected.plan.options.baseline));
      el("Difference").replaceChildren();
      if(!revision||!selected)return;
      const changes=comparePlans(selected.plan,revision.plan);
      if(el("Restore").disabled)changes.unshift("Open the original frozen record and its baseline to restore this revision.");
      el("Difference").append(...(changes.length?changes:["No content differences."]).map(msg=>node("p",msg)));
    };
    const updateState=()=>{
      const {state,history,plan,content}=revision;
      el("State").textContent=state+" · "+content.slice(0,12);
      el("History").replaceChildren(...history.map(h=>node("p",h.state+" • "+h.reason)));
      el("Request").hidden=state!=="Draft";
      el("Sign").hidden=el("Reject").hidden=el("Attest").hidden=state!=="Needs review";
      el("Reason").parentNode.hidden=["Reviewed","Changes requested"].includes(state);
      el("Sign").disabled=!!plan.blocks.length;
      el("Accept").checked=false;el("Reason").value="";
      el("Save").disabled=el("Export").disabled=false;
      el("Review").inert=false;
      el("Verified").textContent="";
      if(state==="Reviewed")el("State").textContent+=" · simulation only";
    };
    function invalidate(){
      seq++;clearTimeout(timer);
      if(revision?.history.length)saveVersion(revision);
      revision=null;
      el("Review").inert=true;
      el("Save").disabled=el("Export").disabled=el("Prev").disabled=el("Next").disabled=true;
      el("State").textContent="Draft";el("Verified").textContent="";
      el("Limits").textContent="";
      el("Claims").replaceChildren();
      el("Preview").textContent="Updating preview…";el("Index").textContent="";
    }
    async function refresh(loaded){
      invalidate();
      const token=seq;
      try{
        const opts=options();
        const plan=assemble(inspectOnce(record),opts.baseline?inspectOnce(records.get(opts.baseline)):null,opts);
        const bytes=render(plan);
        const file=await digest(bytes),content=await digest({plan,file});
        if(token!==seq || !panel.open)return;
        const match=loaded?.content===content && !(plan.blocks.length && loaded.state==="Reviewed");
        revision={plan,bytes,file,content,history:match?loaded.history:[],state:match?loaded.state:"Draft"};
        showSlide();updateState();compare();
        el("Limits").textContent=plan.blocks.length?"Review blocked • "+plan.blocks.join(" · "):
          plan.gaps?num(plan.gaps)+" unsupported or missing checks. Review limitations before signoff.":"Review assumptions and source quality separately.";
        el("Claims").append(node("p","Source record • "+record.id));
        for(const c of plan.claims){
          const row=node("p",c.id+" · "+c.field+" · "+c.status+" · "+c.display);
          if(c.record!==record.id)row.prepend("Baseline "+c.record.slice(0,16)+" · ");
          el("Claims").append(row);
        }
        status(loaded&&!match?"Evidence or rendering changed. Review again.":"CASE Review 1 · "+plan.slides.length+" slides · Local only");
      }catch(err){
        if(token!==seq)return;
        el("Preview").textContent="Preview unavailable.";
        status(err.message);
      }
    }
    function disclosure(){
      const expanded=el("Disclosure").value===controlOpts.disclosure[1];
      el("Writing").hidden=!expanded;
      el("Privacy").textContent=expanded?
        "Includes your wording and speaker notes. Check every slide before sharing.":
        "Aggregate results, settings, source IDs and chart workbooks. No model, raw trials, names or speaker notes.";
    }
    panel.querySelector(".cb-tools").addEventListener("input",e=>{
      disclosure();
      invalidate();
      status("Any edit requires a new review.");
      timer=setTimeout(()=>refresh(),e.target.tagName==="TEXTAREA"?180:0);
    });
    el("Prev").onclick=()=>{slide--;showSlide();};
    el("Next").onclick=()=>{slide++;showSlide();};
    el("Export").onclick=()=>{
      if(revision)download(revision.bytes,type,".pptx");
    };
    el("Save").onclick=async()=>{
      const r=revision;
      if(!r)return;
      const {plan,content,file,state,history}=r;
      const body={type:"CASE_BRIEF_REVIEW",version:1,algorithm:"SHA-256",simulated:true,plan,content,file,state,history};
      const hash=await digest(body);
      if(r!==revision)return;
      download(JSON.stringify({...body,hash},null,2),"application/json",".json");
      saveVersion(r);
    };
    for(const [button,state] of [["Request","Needs review"],["Reject","Changes requested"],["Sign","Reviewed"]]){
      el(button).onclick=()=>{
        if(!revision)return;
        const reason=clean(el("Reason").value).trim();
        if(!reason){status("Enter a reason for this decision.");el("Reason").focus();return;}
        if(state==="Reviewed" && (!el("Accept").checked||revision.plan.blocks.length)){
          status("Confirm the review and resolve all blocking checks.");el("Accept").focus();return;
        }
        revision={...revision,state,history:[...revision.history,{state,reason,when:new Date().toISOString()}]};
        updateState();saveVersion(revision);
        status("Simulated decision saved in this window. Download the review JSON to keep it.");
      };
    }
    el("Revisions").onchange=compare;
    el("Restore").onclick=()=>{
      const v=versions.get(el("Revisions").value);
      if(!v||el("Restore").disabled)return;
      if(revision)saveVersion(revision);
      const o=v.plan.options;
      for(const [k,id] of Object.entries({audience:"Audience",disclosure:"Disclosure",comment:"Comment",notes:"Notes",baseline:"Baseline"}))el(id).value=o[k];
      for(const [k,id] of Object.entries({fiscal:"Fiscal",distribution:"Distribution",floor:"Floor"}))el(id).checked=o[k];
      disclosure();slide=0;refresh(v);
    };
    el("ManifestFile").onchange=async e=>{
      const file=e.target.files[0]; e.target.value="";
      if(!file)return;
      try{
        if(file.size>2000000)throw Error();
        const {hash,...v}=JSON.parse(await file.text());
        if(v.type!=="CASE_BRIEF_REVIEW"||v.version!==1||v.algorithm!=="SHA-256"||v.simulated!==true||
           !/^[a-f0-9]{64}$/.test(v.file)||!Array.isArray(v.history)||v.history.length>2||
           v.history.some((h,i)=>!(i?["Reviewed","Changes requested"]:["Needs review"]).includes(h.state)||typeof h.reason!=="string"||!h.reason.trim()||h.reason.length>400)||
           v.state!==(v.history.at(-1)?.state||"Draft") || !Array.isArray(v.plan?.claims)||v.plan.claims.length>700||
           !Array.isArray(v.plan.slides)||v.plan.slides.length>60 || [...v.plan.claims,...v.plan.slides].some(o=>typeof o?.id!=="string")||
           !/^[a-f0-9]{64}$/.test(v.plan.record) || hash!==await digest(v) || v.content!==await digest({plan:v.plan,file:v.file}))throw Error();
        validateOptions(v.plan.options);
        el("Revisions").value=saveVersion(v);compare();
        status("Review file loaded for comparison. Reopen to check evidence and exact PowerPoint bytes.");
      }catch{status("Invalid, altered or unsupported review file. The active revision is unchanged.");}
    };
    el("VerifyFile").onchange=async e=>{
      const file=e.target.files[0],r=revision;e.target.value="";
      if(!file||!r)return;
      try{
        const match=file.size===r.bytes.length && r.file===await digest(new Uint8Array(await file.arrayBuffer()));
        if(r===revision)el("Verified").textContent=match?"Exact byte match • "+r.state+" (simulation only).":"File differs. No review carries over.";
      }catch{el("Verified").textContent="Could not check this file.";}
    };
    el("Run").textContent="Run "+record.run.meta.runId+" · Review "+record.id.slice(0,12);
    el("Close").onclick=()=>panel.close();
    panel.addEventListener("keydown",e=>e.stopPropagation());
    panel.addEventListener("close",()=>{seq++;clearTimeout(timer);panel.remove();opener?.focus({preventScroll:true});});
    panel.showModal();
    refresh();
    caseReview.list().then(list=>{
      if(!panel.open)return;
      for(const r of list){
        const m=r.run.meta,source=record.run.meta;
        if(source.runId===m.runId || !["units","outputBasis","baseYearFY","methodVersion","quantileConvention"].every(k=>m[k]!==undefined&&m[k]===source[k]))continue;
        records.set(r.id,r);
        el("Baseline").add(new Option(m.runId.slice(0,8)+" · "+usd(r.run.summary.mean)+" mean · "+r.id.slice(0,6),r.id));
      }
      compare();
    }).catch(()=>status("Saved baselines unavailable. Single-run export remains available."));
  }
  return {open};
})();
function openCaseBriefing(record,openerElement){
  caseBriefing.open(record,openerElement);
}
