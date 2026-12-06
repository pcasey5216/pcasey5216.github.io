/* Shared camera plate for the cut between the map and its six route models. */
(() => {
  "use strict";
  const plateWidth = 1536, plateHeight = 1024;
  const plateURL = "assets/atlas-overview.webp";
  // Recorded enamel centerlines, from left to right at 5% intervals. At
  // crossings the hidden centerline continues beneath the overpassing rail.
  // The last tangent determines the camera heading as it approaches the stop.
  const tracks = {
    mca:      { start: .40, end: .647, y: [.508,.486,.465,.436,.400,.365,.305] },
    mta:      { start: .50, end: .789, y: [.771,.753,.725,.686,.631,.571,.518] },
    software: { start: .05, end: .268, y: [.359,.324,.265,.213,.161,.116] },
    dbs:      { start: .60, end: .808, y: [.894,.871,.843,.798,.729,.584] },
    urgent:   { start: .20, end: .544, y: [.308,.343,.371,.386,.394,.400,.412,.433] },
    services: { start: .45, end: .702, y: [.229,.222,.212,.192,.178,.171,.170] },
  };
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const ease = value => { const t = clamp(value, 0, 1); return t*t*(3-2*t); };

  function movingFrame(element, draw) {
    let animation = 0, finish = null;
    function cancel() {
      cancelAnimationFrame(animation);
      finish?.();
      finish = null;
    }
    function move(from, to, duration) {
      cancel();
      const start = performance.now();
      return new Promise(resolve => {
        finish = resolve;
        function tick(now) {
          const time = document.hidden ? 1 : clamp((now-start)/duration,0,1);
          frame.draw(mix(from,to,time));
          if (time < 1) animation = requestAnimationFrame(tick);
          else { finish = null; resolve(); }
        }
        tick(start);
      });
    }
    const frame = {element, draw, move, cancel};
    return frame;
  }

  function position(track, t) {
    const x = mix(track.start, track.end, t);
    const index = (x-track.start)/.05;
    const i = Math.min(track.y.length-2, Math.floor(index)), s = index-i;
    const values = track.y;
    const y0 = values[i], y1 = values[i+1];
    const m0 = (y1-values[Math.max(0,i-1)])/2;
    const m1 = (values[Math.min(values.length-1,i+2)]-y0)/2;
    const y = mix(y0,y1,ease(s)) + m0*s*(1-s)**2 - m1*s*s*(1-s);
    const slope = 6*s*(1-s)*(y1-y0) + (1-s)*(1-3*s)*m0 + s*(3*s-2)*m1;
    return {x, y, heading:Math.atan2(slope*plateHeight,.05*plateWidth)};
  }

  function create(route) {
    if (!Object.hasOwn(tracks, route)) return null;
    const track = tracks[route];
    const layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.dataset.atlasCamera = route;
    layer.style.cssText = "position:fixed;z-index:2147483645;overflow:hidden;pointer-events:none;contain:strict;background:#151d22";
    const plate = new Image(plateWidth, plateHeight);
    plate.alt = "";
    plate.draggable = false;
    // Absolute dimensions avoid an outside stylesheet changing the projection.
    plate.style.cssText = "position:absolute;left:0;top:0;display:block;width:1536px;height:1024px;max-width:none;max-height:none;transform-origin:0 0;will-change:transform";
    plate.src = plateURL;
    const cursor = document.createElement("i");
    cursor.style.cssText = "position:absolute;top:0;left:0;margin:-9px;width:18px;height:18px;box-sizing:border-box;border-radius:50%;border:2px solid #fffff0;background:radial-gradient(circle,#fffff0 0 2px,transparent 3px);box-shadow:0 0 0 1px #131a22,0 2px 5px #0008;opacity:0;will-change:transform";
    layer.append(plate, cursor);
    (document.body || document.documentElement).append(layer);

    function draw(progress, source) {
      const t = clamp(progress, 0, 1);
      const viewport = {left:0,top:0,width:innerWidth,height:innerHeight};
      const start = source || viewport;
      const expand = ease(t / .77);
      const width = mix(start.width, viewport.width, expand);
      const height = mix(start.height, viewport.height, expand);
      layer.style.left = mix(start.left,0,expand)+"px";
      layer.style.top = mix(start.top,0,expand)+"px";
      layer.style.width = width+"px";
      layer.style.height = height+"px";

      // Lock onto the rail before travelling. All six routes finish pointing
      // into the upper-right, matching the entrance of the modeled rail.
      const trace = position(track, ease((t-.10)/.90));
      const aim = ease(t/.57);
      const u = mix(.5,trace.x,aim), v = mix(.5,trace.y,aim);
      const bank = ease((t-.12)/.88);
      const angle = (-.42-trace.heading)*bank;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const pitch = Math.cos(.52*bank), perspective = .21*bank/height;
      // Invert the camera at each screen corner. This gives the footprint on
      // the plate and keeps the crop inside its actual edges at every aspect.
      let minX=0,maxX=0,minY=0,maxY=0;
      for (const y of [-height/2, height/2]) {
        const ry = y/(pitch+perspective*y);
        for (const x of [-width/2, width/2]) {
          const rx = x*(1-perspective*ry);
          const dx = cos*rx+sin*ry, dy = -sin*rx+cos*ry;
          minX=Math.min(minX,dx); maxX=Math.max(maxX,dx);
          minY=Math.min(minY,dy); maxY=Math.max(maxY,dy);
        }
      }
      const fit = Math.max((maxX-minX)/plateWidth,(maxY-minY)/plateHeight);
      // As an outer rail nears the edge, move closer to keep it centered
      // while retaining enough real plate beneath all four viewport corners.
      const centerX = u*plateWidth, centerY = v*plateHeight;
      const scale = Math.max(fit*Math.exp(Math.log(2.9)*ease(t)),
        -minX/centerX,maxX/(plateWidth-centerX),-minY/centerY,maxY/(plateHeight-centerY));
      const a=scale*cos, b=scale*sin, c=-scale*sin, d=scale*cos;
      const e=-a*centerX-c*centerY, f=-b*centerX-d*centerY;
      // Perspective divide varies with distance along the drafting table.
      const wx=-perspective*b, wy=-perspective*d, w0=1-perspective*f;
      const halfW=width/2, halfH=height/2;
      const matrix = [
        a+halfW*wx, pitch*b+halfH*wx, 0, wx,
        c+halfW*wy, pitch*d+halfH*wy, 0, wy,
        0,0,1,0,
        e+halfW*w0, pitch*f+halfH*w0, 0, w0,
      ];
      plate.style.transform = "matrix3d("+matrix.join(",")+")";
      // A sight ring identifies the enamel at crossings while the camera
      // locks on. It clears before the first physical station comes into view.
      const x = trace.x*plateWidth, y = trace.y*plateHeight;
      const depth = wx*x+wy*y+w0;
      const px = halfW+(a*x+c*y+e)/depth, py = halfH+pitch*(b*x+d*y+f)/depth;
      cursor.style.transform = "translate("+px+"px,"+py+"px)";
      cursor.style.opacity = ease(t/.14)*(1-ease((t-.59)/.31));
    }
    return movingFrame(layer, draw);
  }
  function cover(route) {
    const frame = create(route);
    if (!frame) return null;
    frame.draw(1);
    return frame.element;
  }
  const softwareEnamel = ["#37cec7","#8eeee1","#2d6b6b"];
  const dbsEnamel = ["#c99af7","#dec2fa","#5a4478"];
  const mcaEnamel = ["#376fcf","#accbf2","#2356ae"];
  const urgentEnamel = ["#ff7459","#ffb18f","#984d40"];
  const mtaEnamel = ["#dea43d","#ffe1a1","#c28929"];
  const fieldingEnamel = ["#efcc59","#fff0ae","#ac8f37"];
  const fieldingBackRail = ["#76643e","#b8ac81","#54482c"];
  const mcaBackRail = ["#315e89","#93afbb","#27465e"];
  const servicesEnamel = ["#65c589","#b1efc7","#386f4e"];
  const servicesBackRail = ["#41694f","#9fc3a7","#284534"];
  const junctionTracks = {
    prototype: {start:-5.9, blendLength:6.4, offset:3.1, wave:.52, frequency:.8, colors:mtaEnamel},
    fielding:  {start:-7.2, blendLength:8.6, offset:-2.6, wave:0, frequency:0, colors:mtaEnamel},
    "prototype-fielding": {diverges:true, start:-5.2, end:2.9, blendLength:4.6, offset:-3.1, wave:.24, frequency:.8, colors:mtaEnamel,
                          receiving:fieldingEnamel, backRail:fieldingBackRail},
    urgent:    {start:-6.7, blendLength:5.2, offset:-3.6, wave:.65, frequency:.63, colors:urgentEnamel},
    "urgent-fielding": {start:-6.3, blendLength:6.6, offset:3.4, wave:.4, frequency:.7, colors:urgentEnamel,
                        receiving:fieldingEnamel, backRail:fieldingBackRail},
    software:  {start:-7.1, blendLength:7.6, offset:3.7, wave:.57, frequency:.63, colors:softwareEnamel},
    dbs:       {start:-6.5, blendLength:6.8, offset:-3.0, wave:.58, frequency:.78, colors:dbsEnamel,
                receiving:softwareEnamel, backRail:["#307b75","#9ad6cd","#205756"]},
    "dbs-services": {start:-7.2, blendLength:7.4, offset:3.2, wave:.34, frequency:.7, colors:dbsEnamel,
                     receiving:servicesEnamel, backRail:servicesBackRail},
    "mca-services": {start:-6.3, blendLength:6.6, offset:-3.3, wave:.46, frequency:.61, colors:mcaEnamel,
                     receiving:servicesEnamel, backRail:servicesBackRail},
    "software-services": {start:-6.9, blendLength:7.2, offset:-2.8, wave:.58, frequency:.73, colors:softwareEnamel,
                          receiving:servicesEnamel, backRail:servicesBackRail},
    "urgent-services": {start:-6.4, blendLength:6.1, offset:3.4, wave:.46, frequency:.63, colors:urgentEnamel,
                        receiving:servicesEnamel, backRail:servicesBackRail},
    "fielding-services": {start:-7.2, blendLength:8.6, offset:-2.6, wave:0, frequency:0, colors:mtaEnamel,
                          receiving:servicesEnamel, backRail:servicesBackRail},
  };
  // One projected turnout is used in three places: the departing camera, the
  // first frame of the receiving document and the receiving briefing itself.
  function junction(branch, host) {
    if (!Object.hasOwn(junctionTracks, branch)) return null;
    const track = junctionTracks[branch];
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", {alpha:false});
    if (!ctx) return null;
    canvas.setAttribute("aria-hidden", "true");
    canvas.dataset.junctionRail = branch;
    canvas.style.cssText = host
      ? "position:absolute;inset:0;width:100%;height:100%;pointer-events:none"
      : "position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483645;pointer-events:none";
    (host || document.body || document.documentElement).append(canvas);
    function through(x) { return .21*x + .65*Math.sin(x*.32); }
    function branchCurve(x) {
      const spread = ease((track.diverges ? x : -x)/track.blendLength);
      return through(x) + spread*(track.offset + track.wave*Math.sin(x*track.frequency));
    }
    const sendingPath = track.diverges ? through : branchCurve;
    const receivingPath = track.diverges ? branchCurve : through;
    const path = x => x < 0 ? sendingPath(x) : receivingPath(x);
    // Sample the physical rail once. Only its projection changes during travel.
    function strips(fn, from, to) {
      const frames = [];
      const count = Math.ceil((to-from)*5);
      for (let i=0; i<=count; i++) {
        const x = mix(from,to,i/count);
        const slope = (fn(x+.025)-fn(x-.025))/.05;
        const length = Math.hypot(1,slope);
        frames.push({x, z:fn(x), normalX:-slope/length, normalZ:1/length});
      }
      return frames;
    }
    const approach = strips(sendingPath,-20,0), outgoing = strips(receivingPath,0,20);
    const back = track.diverges ? strips(through,0,20) :
      strips(x=>through(x) - Math.sign(track.offset)*1.10*ease(-x/4.5), -20,0);
    const collar = strips(through,-.11,.15), engraving = strips(through,.045,.085);
    function draw(progress) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w < 1 || h < 1) return;
      const ratio = Math.min(devicePixelRatio || 1, 1.5, 1750/Math.max(w,h));
      const bitmapW = Math.round(w*ratio), bitmapH = Math.round(h*ratio);
      if (canvas.width !== bitmapW) canvas.width = bitmapW;
      if (canvas.height !== bitmapH) canvas.height = bitmapH;
      ctx.setTransform(ratio,0,0,ratio,0,0);
      const t = ease(progress);
      const along = mix(track.start, track.end ?? 1.25, t);
      const cross = path(along), height = 1.26;
      const heading = Math.atan((path(along+.04)-path(along-.04))/.08);
      const yaw = .65 - .35*heading;
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      // Lift gently at arrival so the entire joint and both approach rails stay
      // in the static receiving view, even in a compact phone viewport.
      const scale = Math.min(w*.19, h*.34)*(1-.17*Math.sin(t*Math.PI)-.38*ease((t-.55)/.45));
      function project(x,y,z) {
        const dx=x-along, dz=z-cross;
        const depth=dx*sin+dz*cos;
        const k=scale / Math.max(.4, 1+depth*.033);
        return [w*.48+(dx*cos-dz*sin)*k, h*.5-(depth*.46+(y-height)*.94)*k];
      }
      function stroke(points, color, width) {
        ctx.beginPath(); points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
        ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
      }
      const floor=ctx.createLinearGradient(0,0,w,h);
      floor.addColorStop(0,"#10181d"); floor.addColorStop(.6,"#202c32"); floor.addColorStop(1,"#0f171d");
      ctx.fillStyle=floor; ctx.fillRect(0,0,w,h);
      for (let n=-30;n<=30;n++) {
        const ink=n%5===0 ? "#42505a" : "#2b373e";
        stroke([project(n,0,-35),project(n,0,35)],ink,.65);
        stroke([project(-35,0,n),project(35,0,n)],ink,.65);
      }
      // Drawing at model-space offsets keeps the enamel crown, bright machined
      // edges and the shadows attached to the curve as the viewpoint moves.
      function band(frames, a, ya, b, yb, color, shift=0) {
        function corner(frame, offset, elevation) {
          return project(frame.x+frame.normalX*offset+shift,elevation,frame.z+frame.normalZ*offset+shift);
        }
        ctx.beginPath();
        ctx.moveTo(...corner(frames[0],a,ya));
        for (let i=1; i<frames.length; i++) ctx.lineTo(...corner(frames[i],a,ya));
        for (let i=frames.length-1; i>=0; i--) ctx.lineTo(...corner(frames[i],b,yb));
        ctx.closePath(); ctx.fillStyle=color; ctx.fill();
      }
      for(const frames of [back,approach,outgoing]) band(frames,-.27,.01,.42,.01,"#0a111586",.14);
      for(const [fn,from,to] of [[sendingPath,-17,0],[receivingPath,0,17]]){
        for(let x=from+.7;x<to;x+=2.4) {
          const z=fn(x), foot=project(x,.04,z), top=project(x,height-.18,z);
          const r=Math.max(1,scale*.047);
          ctx.fillStyle="#303b40"; ctx.beginPath();ctx.ellipse(...foot,r*2.9,r*.82,-.12,0,2*Math.PI);ctx.fill();
          stroke([foot,top],"#62594a",r*1.9);
          stroke([[foot[0]-r*.38,foot[1]],[top[0]-r*.38,top[1]]],"#aa9d83",r*.46);
        }
      }
      function ribbon(frames, color, highlight, shade) {
        const enamel=ctx.createLinearGradient(-w*.10,h*.92,w*1.08,h*.05);
        enamel.addColorStop(0,shade); enamel.addColorStop(.37,color);
        enamel.addColorStop(.51,highlight); enamel.addColorStop(.65,color); enamel.addColorStop(1,shade);
        const brass=ctx.createLinearGradient(0,0,w,h);
        brass.addColorStop(0,"#6a6254"); brass.addColorStop(.41,"#b6ab91");
        brass.addColorStop(.52,"#dbd0b8"); brass.addColorStop(.69,"#8e816b"); brass.addColorStop(1,"#665e52");
        band(frames,-.28,height-.25,.28,height-.25,"#5c5143");
        band(frames,-.28,height-.25,-.28,height,brass);
        band(frames,.28,height-.25,.28,height,brass);
        band(frames,-.28,height-.035,.28,height-.035,"#e1dbc5");
        band(frames,-.28,height,-.24,height+.043,highlight);
        band(frames,-.24,height+.043,.16,height+.067,enamel);
        band(frames,.16,height+.067,.25,height+.029,shade);
        band(frames,.25,height+.029,.28,height,highlight);
      }
      ribbon(back,...(track.backRail || mcaBackRail));
      ribbon(approach,...track.colors);
      ribbon(outgoing,...(track.receiving || mcaEnamel));
      band(collar,-.35,height-.12,.35,height-.12,"#a48e66");
      band(collar,-.35,height+.13,.35,height+.13,"#e4d9ba");
      band(collar,.35,height-.12,.35,height+.13,"#92846a");
      band(engraving,-.32,height+.14,.32,height+.14,"#755f44");
    }
    return movingFrame(canvas, draw);
  }
  window.atlasJourneyFrame = {create, cover, junction};
})();
