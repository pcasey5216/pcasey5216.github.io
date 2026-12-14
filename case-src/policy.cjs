// Script hashes must use the LF-normalized text parsed by the browser, including whitespace.
const {createHash}=require("node:crypto");
function seal(html,standalone){
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if(scripts.length!==1) throw Error("Expected the single inline CASE program");
  const js=scripts[0][1].replace(/\r\n?/g,"\n");
  const digest=createHash("sha256").update(js).digest("base64");
  const policy=[
    "default-src 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'none'",
    "script-src 'sha256-"+digest+"'", "script-src-attr 'none'",
    // The worksheet sets per-cell dimensions, chart colors and progress values.
    "style-src 'unsafe-inline'", "img-src data: blob:", "worker-src blob:",
    // The synthetic self-test uses a sandboxed srcdoc frame, with no same-origin privilege.
    "frame-src 'self'", "connect-src "+(standalone?"'none'":"'self'")
  ].join("; ");
  const tag='<meta http-equiv="Content-Security-Policy" content="'+policy+'" />';
  const previous=/^  <meta http-equiv="Content-Security-Policy" content="[^"]+" \/>\n/m;
  const anchor='  <meta charset="utf-8" />\n';
  if(!html.includes(anchor)) throw Error("Missing CASE charset declaration");
  return html.replace(previous,"").replace(anchor,anchor+'  '+tag+'\n');
}
function responseHeaders(html){
  const csp=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  if(!csp) throw Error("Build the entry with case-src/build.cjs before previewing");
  return {
    "Content-Security-Policy":csp+"; frame-ancestors 'none'",
    "X-Frame-Options":"DENY",
    "X-Content-Type-Options":"nosniff",
    "Referrer-Policy":"no-referrer",
    "Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cache-Control":"no-store"
  };
}
module.exports={seal,responseHeaders};
