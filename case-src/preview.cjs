// Local review server. Only the single generated training entry is addressable.
// No checkout, notes, test logs, named scenarios or workbook-derived data are served.
const http=require("node:http");
const path=require("node:path");
const {readFileSync}=require("node:fs");
const {entry}=require("./demo.cjs");
const {seal,responseHeaders}=require("./policy.cjs");

function loadPreview(file){
  const html=readFileSync(file,"utf8").replace(/\r\n/g,"\n");
  if(!html.includes("/ Training demo (v") || html.includes("case-reference-example") ||
    !html.includes("demo:case_v4_0_state") || seal(html,true)!==html){
    throw Error("Expected a training demo with a current content policy. Generate it with case-src/demo.cjs.");
  }
  return {html,headers:responseHeaders(html)};
}
function makePreview({html,headers}){
  return http.createServer((req,res)=>{
    const answer=(code,mime,body,extra={})=>{
      res.writeHead(code,{...headers,"Content-Type":mime+"; charset=utf-8",...extra});
      res.end(req.method==="HEAD" ? undefined : body);
    };
    if(!["GET","HEAD"].includes(req.method)) return answer(405,"text/plain","Read-only preview.",{Allow:"GET, HEAD"});
    const requested=req.url.split("?")[0];
    if(requested==="/") return answer(302,"text/plain","Open CASE.",{Location:"/"+entry});
    if(requested!=="/"+entry) return answer(404,"text/plain","Page unavailable. Return to / to open CASE.");
    answer(200,"text/html",html);
  });
}
if(require.main===module){
  const folder=process.argv[2];
  if(!folder) throw Error("Usage: node case-src/preview.cjs <generated-demo-folder> [--headers]");
  const release=loadPreview(path.resolve(folder,entry));
  if(process.argv.includes("--headers")){
    console.log(JSON.stringify(release.headers,null,2));
  }else{
    const port=Number(process.env.CASE_PREVIEW_PORT || 8137);
    const server=makePreview(release);
    server.listen(port,"127.0.0.1",()=>console.log("CASE demo at http://127.0.0.1:"+server.address().port+"/"+entry));
  }
}
module.exports={loadPreview,makePreview};
