/* Perspective canvas artwork for the AAF route view. All positions are in model units. */
(function () {
  "use strict";

  const TAU = 2 * Math.PI;
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const mix = (a, b, weight) => a + (b-a)*weight;
  function smooth(value) {
    const t=clamp(value,0,1);
    return t*t*(3-2*t);
  }
  const point = (x, y, z) => ({ x, y, z });
  const mcaStyles = [
    { width: 0.55, height: 1.49, color: [7, 45, 178], edge: [176, 210, 253] },
    { width: 0.30, height: 0.86, color: [33, 129, 139], edge: [123, 208, 208] },
    { width: 0.29, height: 0.89, color: [124, 98, 173], edge: [214, 193, 239] }
  ];
  const stationColors = {
    mca:      {inlay:[52,123,205], rim:[97,165,239], shade:[42,83,138]},
    mta:      {inlay:[205,143,41], rim:[235,183,103],shade:[113,82,48]},
    software: {inlay:[55,206,199], rim:[142,238,225],shade:[45,107,107]},
    dbs:      {inlay:[201,154,247],rim:[222,194,250],shade:[90,68,120]},
    urgent:   {inlay:[255,116,89], rim:[255,177,143],shade:[118,62,55]},
    services: {inlay:[101,197,137],rim:[168,224,179],shade:[48,96,61]}
  };

  // The two companion routes have independent curves and levels on the same table.
  function mcaTrack(id, t) {
    if (id === 1) return 4.85 + 0.31 * t + 1.25 * Math.sin(t * 0.4 + 1.4);
    if (id === 2) return -5.25 + 0.35 * t + 1.55 * Math.sin(t * 0.4 - 1.6);
    return 0.34*t+2.24*Math.tanh((t-2.0)/1.75)+1.34*Math.tanh((t+5.0)/1.70)
      +0.69*Math.sin((t+8.0)*0.57);
  }

  function routeLayout(route, stopCount, decisions, stopPhases) {
    const prototype = route === "prototype";
    const mta = prototype || route === "fielding";
    const software = route === "software";
    const dbs = route === "dbs";
    const urgent = route === "urgent";
    const services = route === "services";
    const closedEnd = urgent || services;
    const originalStops=prototype ? [-4.9,-.25,5.55] : route==="fielding" ? [-4.8,.75,5.65]
      : software ? [-4.95,.05,6.3] : dbs ? [-5.0,.45,5.80] : [-4.9,.35,5.7];
    // Keep the model-space distance between stations as more events are authored.
    // Simply squeezing more collars into the original span makes phone pins overlap.
    const [first,middle,end]=originalStops;
    const stops=Array.from({length:stopCount},(_,i)=>
      first+Math.floor(i/2)*(end-first)+(i%2)*(middle-first));
    const last=stops[stopCount-1];
    const range=[first-13,Math.max(end,last)+20];
    // Shift lanes between the last stop in one phase and the first in the next.
    const handoffs=[];
    if(urgent || services)for(let i=1;i<stops.length;i++){
      if(stopPhases[i]&&stopPhases[i-1]&&stopPhases[i]!==stopPhases[i-1]){
        handoffs.push((stops[i-1]+stops[i])/2);
      }
    }
    const loopStart=stops[Math.floor((stopCount-1)/2)], loopEnd=last+1.3;
    const railStyles = mta ? [
      {width:0.53,height:1.46,color:[221,142,28],edge:[255,219,142]},
      {width:0.19,height:0.67,color:[62,75,88],edge:[118,129,139]}
    ] : software ? [
      {width:0.54,height:1.42,color:[18,163,169],edge:[159,247,239]},
      {width:0.22,height:1.42,color:[32,111,118],edge:[113,200,195],range:[loopStart,loopEnd]}
    ] : dbs ? [
      {width:.55,height:1.48,color:[151,94,205],edge:[221,190,251]},
      {width:.18,height:.62,color:[76,72,98],edge:[151,141,170]}
    ] : urgent ? [
      {width:.55,height:1.46,color:[230,88,63],edge:[255,185,155],range:[first-12,last+1.35]}
    ] : services ? [
      {width:.55,height:1.44,color:[71,161,101],edge:[188,239,197],range:[first-12,last+1.35]}
    ] : mcaStyles;
    function track(id,t) {
      if(services){
        // Long sweeps leave room for the management stops downstream of award.
        const plan=.14*t+1.34*Math.sin((t-first)*.28-.83);
        const develop=handoffs.length ? 2.5*smooth((t-handoffs[0]+3.6)/7.2) : 0;
        const execute=handoffs.length>1 ? 3.25*smooth((t-handoffs[1]+3.6)/7.2) : 0;
        return plan+develop-execute;
      }
      if(urgent){
        let spine=.095*t+.66*Math.sin((t-first)*.33-.32);
        for(let i=0;i<handoffs.length;i++){
          spine+=(i%2?-3.7:3.2)*smooth((t-handoffs[i]+2.1)/4.2);
        }
        return spine;
      }
      if(dbs) {
        // A stepped alignment follows the business route from need into support.
        // Its thinner drafting rail has no events or station hardware.
        const spine=.11*t+1.1*Math.tanh((t+1.4)/1.6)-1.4*Math.tanh((t-5.2)/1.4)
          +1.36*Math.sin(t*.32+.45)+.38*Math.sin(t*.73);
        return id ? spine+3.7+.68*Math.sin(t*.28) : spine;
      }
      if(software) {
        const main=.19*t+1.44*Math.tanh((t+2.4)/1.6)-1.17*Math.tanh((t-3.8)/1.05)
          +.52*Math.sin(t*.50-.8);
        if(!id)return main;
        // A returning rail rejoins the release line without adding a fourth decision.
        const loop=clamp((t-loopStart)/(loopEnd-loopStart),0,1);
        return main+3.6*Math.pow(Math.sin(loop*Math.PI),1.65);
      }
      if(!mta)return mcaTrack(id,t);
      // Each branch has its own physical rail. The thin graphite line is unmarked context.
      if(id===1)return prototype ? 5.2+.28*t+1.65*Math.sin(t*.29+.6)
        : -5.95+.31*t+1.05*Math.sin(t*.38-.7);
      if(prototype)return .42*t+1.96*Math.sin(t*.53+.36)+.36*Math.sin(t*.9-1);
      return .30*t+1.73*Math.tanh((t+3.6)/1.60)+1.16*Math.tanh((t-3.7)/1.16)
        +.35*Math.sin(t*.42-.9);
    }
    function frame(id, t) {
      const slope=(track(id,t+0.015)-track(id,t-0.015))/0.03;
      const length=Math.hypot(1,slope);
      return {x:t,y:railStyles[id].height+.09*Math.sin(t*.6+(software?0:id)),
        z:track(id,t),tx:1/length,tz:slope/length};
    }
    const collarColors=stationColors[mta?"mta":route];
    // Each collar gets its own material identity so the shader can highlight that stop.
    const inlays=stops.map(()=>collarColors.inlay.slice());
    const anchors=stops.map(t=>{
      const f=frame(0,t);
      return point(f.x,f.y+.55,f.z);
    });
    const handoffMarks=services ? [] : handoffs.map(t=>{
      const f=frame(0,t);
      return [[-.25,-2],[0,-2],[0,2],[.25,2]].map(([along,across])=>local(f,along,across,-f.y+.014));
    });
    if(services){
      // One dimension line per authored phase, etched into the table beside its events.
      const ends=[first-1.4,...handoffs,last+1.4];
      for(let i=1;i<ends.length;i++){
        const start=ends[i-1]+.30, end=ends[i]-.30;
        const segments=Math.max(2,Math.ceil((end-start)*2));
        const bracket=[];
        for(let j=0;j<=segments;j++){
          const f=frame(0,mix(start,end,j/segments));
          if(j===0)bracket.push(local(f,0,-1.02,-f.y+.014));
          bracket.push(local(f,0,-1.52,-f.y+.014));
          if(j===segments)bracket.push(local(f,0,-1.02,-f.y+.014));
        }
        handoffMarks.push(bracket);
      }
    }
    // Equal fractions of a scroll leg cover equal physical distances around its bends.
    const samples=96;
    const arc=stops.slice(0,-1).map((start,leg)=>{
      const distances=new Float64Array(samples+1);
      const step=(stops[leg+1]-start)/samples;
      let previous=track(0,start);
      for(let i=1;i<=samples;i++){
        const next=track(0,start+step*i);
        distances[i]=distances[i-1]+Math.hypot(step,next-previous);
        previous=next;
      }
      return distances;
    });
    function travelAt(progress) {
      if(!arc.length)return first;
      const leg=Math.min(arc.length-1,Math.floor(progress)), distances=arc[leg];
      const distance=(progress-leg)*distances[samples];
      let low=0,high=samples;
      while(high-low>1) {
        const middle=(low+high)>>1;
        if(distances[middle]<distance)low=middle;
        else high=middle;
      }
      const localT=(distance-distances[low])/(distances[high]-distances[low]);
      return mix(stops[leg],stops[leg+1],(low+localT)/samples);
    }
    const ground={x:-24,z:-24,extent:Math.max(60,range[1]+26)};
    return {stops,anchors,track,frame,railStyles,inlays,collarColors,closedEnd,services,decisions,range,ground,travelAt,handoffMarks};
  }

  function local(f, along, across, up) {
    return point(f.x + along * f.tx - across * f.tz, f.y + up,
      f.z + along * f.tz + across * f.tx);
  }

  const metal = [169, 145, 113];
  const silver = [198, 204, 211];
  const darkMetal = [54, 58, 65];

  function buildModel(layout) {
    const {frame,stops,railStyles,inlays:stationInlays,collarColors,closedEnd}=layout;
    const faces = [];
    const pins = [];

    function face(vertices, material, tint, finish, highlight = 0) {
      const a = vertices[0], b = vertices[1], c = vertices[2];
      const ab = point(b.x-a.x, b.y-a.y, b.z-a.z);
      const ac = point(c.x-a.x, c.y-a.y, c.z-a.z);
      const nx = ab.y*ac.z-ab.z*ac.y;
      const ny = ab.z*ac.x-ab.x*ac.z;
      const nz = ab.x*ac.y-ab.y*ac.x;
      const len = Math.hypot(nx, ny, nz) || 1;
      faces.push({ vertices, normal: point(nx/len, ny/len, nz/len),
        material, tint, finish, highlight });
    }

    // Build one continuous solid from a rounded enamel crown and a brushed-metal substrate.
    function ribbon(id) {
      const s = railStyles[id];
      const profile = [
        [-0.91,-0.27],[-1,-0.22],[-1.005,-0.065],[-1,-0.035],
        [-0.992,0.0],[-0.96,0.045],[-0.87,0.065],[-0.58,0.084],
        [0.04,0.094],[0.60,0.083],[0.88,0.062],[0.968,0.04],
        [0.998,0],[1,-0.047],[1,-0.066],[1,-0.18],[0.91,-0.23]
      ];
      const sideMaterials = [
        [darkMetal,0.75,1], [metal,0.92,1], [silver,1.06,1], [darkMetal,0.72,1],
        [s.edge,1.02,1], [s.edge,0.88,1], [s.color,1.15,2], [s.color,1.05,2],
        [s.color,0.98,2], [s.color,1.05,2], [s.edge,0.90,1], [s.edge,1.02,1],
        [s.color,0.60,2], [silver,1.18,1], [metal,0.84,1], [darkMetal,0.68,1]
      ];
      let last = null;
      const [from,to]=s.range||layout.range;
      const sectionCount = Math.ceil((to-from)*4.4);
      for (let i=0; i<=sectionCount; i++) {
        const t = mix(from,to,i/sectionCount);
        const f = frame(id, t);
        const row = profile.map(([u,h]) => local(f,0,u*s.width,h*(id===0 ? 1 : 0.77)));
        if (last) {
          for (let j=0; j<row.length-1; j++) {
            const [material,tint,finish] = sideMaterials[j];
            // Finish 3 carries the scroll position along the active enamel ribbon.
            const isTip=closedEnd&&i===sectionCount;
            face([last[j],last[j+1],row[j+1],row[j]],isTip?silver:material,tint,
              isTip?1:id===0 && finish===2?3:finish);
          }
        }
        last = row;
      }
      if(closedEnd){
        // End the worked route just past its final recorded decision.
        const f=frame(id,to),center=local(f,0,0,-.072);
        for(let i=0;i<last.length;i++){
          const a=last[i],b=last[(i+1)%last.length];
          face([center,a,b,b],silver,.89,1);
        }
      }
    }

    // Lathed mounting feet catch the warm edge light underneath the cool enamel.
    function mountFoot(id, t) {
      const f = frame(id,t);
      const r = id===0 ? 0.27 : 0.18;
      const profile = [
        [0.94,0.005],[1,0.039],[1,0.095],[0.88,0.119],
        [0.44,0.123],[0.39,0.18],[0.35,f.y-0.30],[0.63,f.y-0.27],[0.63,f.y-0.17]
      ];
      const stamps = [darkMetal,metal,silver,[121,112,99],darkMetal,metal,metal,darkMetal];
      const ring = (a,h) => point(f.x + r*a[0]*Math.cos(h),a[1],f.z+r*a[0]*Math.sin(h));
      for(let k=0;k<16;k++) {
        const a = k*TAU/16, b=(k+1)*TAU/16;
        for(let j=0;j<profile.length-1;j++) {
          face([ring(profile[j],a),ring(profile[j+1],a),ring(profile[j+1],b),ring(profile[j],b)],
            stamps[j],id===0?0.96:0.78,1);
        }
      }
      for(let k=0;k<3;k++) {
        const a=k*TAU/3+.16;
        const sx=f.x+r*.70*Math.cos(a),sz=f.z+r*.70*Math.sin(a);
        const head=[];
        for(let j=0;j<8;j++)head.push(point(sx+r*.095*Math.cos(-j*TAU/8),
          .124,sz+r*.095*Math.sin(-j*TAU/8)));
        for(let j=1;j<head.length-1;j++)
          face([head[0],head[j],head[j+1],head[j+1]],darkMetal,.65,0);
      }
      pins.push({x:f.x,z:f.z,r});
    }

    // A chamfered annulus wraps the rail. Its central opening shows the blue enamel.
    function collar(t, index) {
      const f = frame(0,t);
      const section = [
        [-0.30,0.57],[-0.30,0.64],[-0.277,0.688],[-0.223,0.717],
        [-0.197,0.717],[-0.184,0.708],[-0.17,0.716],[0.101,0.716],
        [0.111,0.709],[0.160,0.718],[0.204,0.718],[0.245,0.681],
        [0.264,0.635],[0.264,0.57],[0.245,0.548],[-0.277,0.548],[-0.30,0.57]
      ];
      const bands = [darkMetal,silver,silver,silver,metal,darkMetal,silver,
        darkMetal,stationInlays[index],silver,silver,silver,
        collarColors.rim,collarColors.shade,darkMetal,darkMetal];
      // Only an explicitly classified decision receives a second enamel band.
      if(layout.decisions[index])bands[3]=stationInlays[index];
      const around = (pair, a) => local(f,pair[0],pair[1]*Math.cos(a),pair[1]*Math.sin(a)-0.035);
      const slices = 48;
      for(let k=0;k<slices;k++) {
        const a=k*TAU/slices, b=(k+1)*TAU/slices;
        for(let j=0;j<section.length-1;j++) {
          const verts = [around(section[j],a),around(section[j+1],a),
            around(section[j+1],b),around(section[j],b)];
          face(verts,bands[j],1,1,j===12 ? 0.20 : 0);
        }
      }
      // A narrow cobalt index inset in the top surface distinguishes each sleeve.
      for(let k=0;k<=index;k++) {
        const a=1.53+k*0.082;
        const p1=[-0.125,0.721],p2=[0.06,0.721];
        face([around(p1,a),around(p2,a),around(p2,a+0.026),around(p1,a+0.026)],
          stationInlays[index],0.97,0,0.15);
      }
    }

    for(let id=0;id<railStyles.length;id++) {
      ribbon(id);
      const range=railStyles[id].range||layout.range;
      for(let t=range[0]+(railStyles[id].range?1.8:3+id);t<range[1]-.1;t+=3.30) {
        if(id!==0 || stops.every(s=>Math.abs(s-t)>0.90)) mountFoot(id,t);
      }
    }
    stops.forEach((t,i)=>{
      mountFoot(0,t); collar(t,i);
      // Three flush marks before a collar make its approach visible in either direction.
      for(let k=0;k<3;k++) {
        const f=frame(0,t-1.03+k*.19), stripe=railStyles[0].edge;
        for(const side of [-1,1]) {
          const inner=side*(.18+.036*k),outer=side*.37;
          const verts=[local(f,-.028,inner,.097),local(f,.028,inner,.097),
            local(f,.028,outer,.094),local(f,-.028,outer,.094)];
          face(side>0?verts.reverse():verts,stripe,1,0,.16);
        }
      }
    });
    return {mesh:flattenMesh(faces,stationInlays),pins};
  }

  // Shared vertex normals keep enamel and turned metal smooth at every scale.
  // A small depth buffer also sorts the front and back of each pierced sleeve correctly.
  function flattenMesh(faces,stationInlays) {
    const vertices=[], triangles=[], keys=new Map(), materialIds=new Map();
    for(const face of faces) {
      if(!materialIds.has(face.material))materialIds.set(face.material,materialIds.size);
      const ids=face.vertices.map(p=>{
        const key=[Math.round(p.x*10000),Math.round(p.y*10000),Math.round(p.z*10000),
          materialIds.get(face.material),face.finish].join(":");
        let id=keys.get(key);
        if(id===undefined) {
          id=vertices.length;keys.set(key,id);
          vertices.push({x:p.x,y:p.y,z:p.z,nx:0,ny:0,nz:0,count:0,tint:0,
            rgb:face.material,finish:face.finish,highlight:face.highlight,
            station:stationInlays.indexOf(face.material)});
        }
        const v=vertices[id];
        v.nx+=face.normal.x;v.ny+=face.normal.y;v.nz+=face.normal.z;
        v.tint+=face.tint;v.count++;
        return id;
      });
      triangles.push(ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]);
    }
    const packed=new Float32Array(vertices.length*13);
    vertices.forEach((v,i)=>{
      const len=Math.hypot(v.nx,v.ny,v.nz)||1;
      packed.set([v.x,v.y,v.z,v.nx/len,v.ny/len,v.nz/len,
        v.rgb[0]/255,v.rgb[1]/255,v.rgb[2]/255,v.tint/v.count,v.finish,v.highlight,v.station],i*13);
    });
    const IndexArray=vertices.length>65535 ? Uint32Array : Uint16Array;
    return {vertices:packed,indices:new IndexArray(triangles)};
  }

  // A projected vector route keeps scrolling and station anchors available without WebGL.
  // Cache the world-space curves, then redraw a small number of paths per scroll frame.
  function vectorRoute(ctx,layout) {
    const rails=layout.railStyles.map((style,id)=>{
      const [start,end]=style.range||layout.range;
      const sections=Math.ceil((end-start)*3.8);
      const rows=Array.from({length:sections+1},(_,i)=>{
        const f=layout.frame(id,mix(start,end,i/sections)),w=style.width;
        return {left:local(f,0,-w,.07),right:local(f,0,w,.07),
          under:local(f,0,-w,-.20),floor:point(f.x+.18,0,f.z-.25)};
      });
      const feet=[];
      const from=start+(style.range?1.8:3+id);
      for(let x=from;x<end-.1;x+=3.3) {
        if(id || layout.stops.every(t=>Math.abs(t-x)>.9))feet.push(layout.frame(id,x));
      }
      if(!id)layout.stops.forEach(t=>feet.push(layout.frame(id,t)));
      return {style,rows,feet};
    });
    const css=(rgb,factor=1)=>"rgb("+rgb.map(v=>Math.min(255,Math.round(v*factor))).join(",")+")";
    const ramps=layout.railStyles.map(s=>[css(s.color,.77),css(s.color,1.13),css(s.edge)]);
    const stations=layout.stops.map((t,index)=>{
      const f=layout.frame(0,t),approach=[];
      for(let k=0;k<3;k++){
        const at=layout.frame(0,t-1.03+k*.19);
        for(const side of [-1,1])approach.push([local(at,0,side*(.18+.036*k),.10),local(at,0,side*.37,.10)]);
      }
      const hoop=(along,radius)=>Array.from({length:25},(_,i)=>{
        const a=Math.PI*(1-i/24);
        return local(f,along,radius*Math.cos(a),radius*Math.sin(a)-.035);
      });
      return {f,approach,body:hoop(0,.69),bands:layout.decisions[index]?[-.115,.115].map(d=>hoop(d,.70)):[]};
    });
    return function render(camera,width,height,ratio) {
      const {project,follow,scale}=camera;
      ctx.setTransform(ratio,0,0,ratio,0,0);
      const paint=ctx.createLinearGradient(0,0,width*.8,height);
      paint.addColorStop(0,"#202731");paint.addColorStop(.5,"#282e35");paint.addColorStop(1,"#131922");
      ctx.fillStyle=paint;ctx.fillRect(0,0,width,height);
      const screen=p=>project(p.x,p.y,p.z);
      function path(points) {
        ctx.beginPath();
        for(let i=0;i<points.length;i++) {
          const p=points[i];
          if(!i)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
        }
      }
      function stroke(points,color,weight) {
        path(points);ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke();
      }
      function fill(points,color) {
        path(points);ctx.closePath();ctx.fillStyle=color;ctx.fill();
      }
      function ring(x,z,r,color,weight) {
        const points=[];
        for(let i=0;i<=28;i++)points.push(project(x+r*Math.cos(i*TAU/28),.008,z+r*Math.sin(i*TAU/28)));
        stroke(points,color,weight);
      }
      const gridEnd=layout.ground.extent-24;
      for(let v=-24;v<=gridEnd;v+=2.7) {
        stroke([project(v,0,-24),project(v,0,gridEnd)],"#343d47",.6);
        stroke([project(-24,0,v),project(gridEnd,0,v)],"#343d47",.6);
      }
      ctx.setLineDash([3,3]);
      layout.stops.forEach(t=>ring(t,layout.track(0,t),1.18,"#465563",.8));
      ctx.setLineDash([]);
      for(const mark of layout.handoffMarks)stroke(mark.map(screen),layout.services?"#739687":"#91685e",1.2);
      ring(follow.x,follow.z,.85,css(rails[0].style.color,.72),1.4);
      for(const rail of rails) {
        stroke(rail.rows.map(r=>screen(r.floor)),"rgba(3,7,12,.35)",Math.max(2,scale*rail.style.width*2.5));
      }
      // Context routes sit below the active line where tracks cross.
      for(let id=rails.length-1;id>=0;id--) {
        const {style,rows,feet}=rails[id];
        for(const f of feet) {
          const foot=project(f.x,.05,f.z);
          if(foot.x< -24||foot.x>width+24||foot.y<0||foot.y>height+24)continue;
          const top=project(f.x,f.y-.15,f.z),radius=Math.max(2,foot.f*(id?.17:.24));
          ctx.beginPath();ctx.ellipse(foot.x,foot.y,radius,radius*.56,0,0,TAU);
          ctx.fillStyle="#88929b";ctx.fill();
          stroke([foot,top],"#5e6267",Math.max(2,radius*.8));
        }
        const left=rows.map(r=>screen(r.left)),right=rows.map(r=>screen(r.right));
        const lower=rows.map(r=>screen(r.under));
        fill(left.concat(lower.reverse()),"#8a8176");
        const coating=ctx.createLinearGradient(0,height,width,0);
        coating.addColorStop(0,ramps[id][0]);coating.addColorStop(.53,ramps[id][1]);
        coating.addColorStop(1,ramps[id][0]);
        fill(left.concat([...right].reverse()),coating);
        stroke(left,ramps[id][2],1.1);stroke(right,ramps[id][2],.8);
        if(layout.closedEnd)fill([left.at(-2),left.at(-1),right.at(-1),right.at(-2)],"#c4c9cc");
      }
      const f=follow,w=rails[0].style.width;
      stroke([screen(local(f,0,-w*.94,.10)),screen(local(f,0,w*.94,.10))],"#fff4d9",Math.max(2,scale*.09));
      for(const station of stations) {
        const anchor=screen(station.f),margin=2*anchor.f+3;
        if(anchor.x< -margin||anchor.x>width+margin||anchor.y< -margin||anchor.y>height+margin)continue;
        for(const stripe of station.approach)stroke(stripe.map(screen),ramps[0][2],1);
        const hoop=station.body.map(screen),size=Math.max(3,anchor.f*.32);
        const band=ctx.createLinearGradient(0,anchor.y-size*2,0,anchor.y+size);
        band.addColorStop(0,"#f3efe7");band.addColorStop(.4,"#c2c3c1");band.addColorStop(.83,"#7f8689");
        band.addColorStop(1,"#40464b");
        stroke(hoop,"#43484d",size+2);stroke(hoop,band,size);
        for(const band of station.bands)stroke(band.map(screen),ramps[0][2],Math.max(1,size*.13));
      }
    };
  }


  const models=new Map();
  function draftingSurface(layout,model) {
    const tile=document.createElement("canvas");
    const size=1024;
    tile.width=size;tile.height=size;
    const c=tile.getContext("2d");
    const groundBounds=layout.ground,unit=size/groundBounds.extent;
    const tx=x=>(x-groundBounds.x)*unit, tz=z=>(z-groundBounds.z)*unit;
    c.fillStyle="#242a33";c.fillRect(0,0,size,size);
    c.lineWidth=.65;c.strokeStyle="rgba(137,160,181,.14)";
    c.beginPath();
    for(let v=-24;v<=groundBounds.extent-24;v+=2.7) {
      c.moveTo(tx(v),0);c.lineTo(tx(v),size);
      c.moveTo(0,tz(v));c.lineTo(size,tz(v));
    }
    c.stroke();
    c.strokeStyle=layout.services?"#719586":"#956e63";c.lineWidth=1.25;
    for(const mark of layout.handoffMarks){
      c.beginPath();
      mark.forEach((p,i)=>i?c.lineTo(tx(p.x),tz(p.z)):c.moveTo(tx(p.x),tz(p.z)));
      c.stroke();
    }
    layout.stops.forEach(x=>{
      const z=layout.track(0,x),r=1.18;
      c.beginPath();c.setLineDash([1.5,2]);c.strokeStyle="rgba(165,184,198,.25)";
      c.arc(tx(x),tz(z),r*unit,0,TAU);c.stroke();c.setLineDash([]);
      c.beginPath();c.moveTo(tx(x-.18),tz(z));c.lineTo(tx(x+.18),tz(z));
      c.moveTo(tx(x),tz(z-.18));c.lineTo(tx(x),tz(z+.18));c.stroke();
    });
    for(let id=0;id<layout.railStyles.length;id++) {
      const style=layout.railStyles[id];
      c.filter="blur(4px)";c.lineWidth=unit*style.width*2.65;
      c.strokeStyle="rgba(0,3,9,.43)";c.lineCap="round";c.lineJoin="round";
      c.beginPath();
      const [start,end]=style.range||layout.range;
      for(let i=0;i<=145;i++) {
        const t=mix(start,end,i/145);
        const x=tx(t+.22), y=tz(layout.track(id,t)-.34);
        if(i===0)c.moveTo(x,y);else c.lineTo(x,y);
      }
      c.stroke();c.filter="none";
    }
    for(const p of model.pins) {
      const r=p.r*unit*1.6;
      const shadow=c.createRadialGradient(tx(p.x+.07),tz(p.z-.1),0,tx(p.x+.07),tz(p.z-.1),r);
      shadow.addColorStop(0,"rgba(1,3,6,.94)");shadow.addColorStop(.55,"rgba(1,3,6,.58)");
      shadow.addColorStop(1,"rgba(1,3,6,0)");c.fillStyle=shadow;
      c.fillRect(tx(p.x+.07)-r,tz(p.z-.1)-r,2*r,2*r);
    }
    return tile;
  }

  function makeCamera(layout,width,height,progress,approach) {
    const t=layout.travelAt(progress)-3.65*approach;
    const follow=layout.frame(0,t);
    const overview=1-smooth(progress/.86);
    // Ease lower between stops, then lift at each collar to show the receiving station.
    const cruise=Math.sin(progress*Math.PI)**2;
    const tangent=layout.frame(0,t+.55);
    // At the handoff the local rail runs lower left to upper right, just as it
    // does at the landing point on the map, regardless of this route's bend.
    const railHeading=.57-Math.atan2(follow.tz,follow.tx);
    const yaw=mix(mix(.22-.24*tangent.tz,-.08,overview),railHeading,approach);
    const shallow=height<width*.43;
    const pitch=mix(mix((shallow ? .65 : .75)-.14*cruise,shallow ? .48 : .72,overview),.89,approach);
    const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
    const distance=mix(mix(15.5,20.2,overview),9.2,approach);
    const span=mix(mix(12.4-.85*cruise,17.5,overview),6.8,approach);
    const scale=Math.min(width/span,height/mix(mix(4.45,5.1,overview),2.4,approach));
    let focal=scale*distance;
    const cam=point(follow.x-distance*sy*cp,follow.y+distance*sp,follow.z-distance*cy*cp);
    const right=[cy,0,-sy],up=[sy*sp,cp,cy*sp],forward=[sy*cp,-sp,cy*cp];
    // On a very shallow landscape stage, reserve room for the station name above its pin.
    const labelHeadroom=clamp((98-height)*.25,0,8);
    let viewX=width*mix(.42+.05*smooth(progress-(layout.stops.length-2)),.5,approach);
    let viewY=mix(height*(height<185?.68:.59)+labelHeadroom,height*.52,approach);
    // Frame the nearest three entry stations instead of shrinking the entire extended route.
    // Release that framing continuously as the reader travels to the second station.
    if(overview>0) {
      const anchors=layout.anchors.slice(0,3).map(p=>project(p.x,p.y,p.z));
      const minX=Math.min(...anchors.map(a=>a.x)),maxX=Math.max(...anchors.map(a=>a.x));
      const minY=Math.min(...anchors.map(a=>a.y)),maxY=Math.max(...anchors.map(a=>a.y));
      const side=Math.min(58,width*.14), top=Math.min(72,height*.46), bottom=Math.min(36,height*.14);
      const fit=Math.min(1,(width-2*side)/Math.max(1,maxX-minX),
        (height-top-bottom)/Math.max(1,maxY-minY));
      const weight=overview*(1-approach);
      focal*=1+(fit-1)*weight;
      const left=viewX+(minX-viewX)*fit,right=viewX+(maxX-viewX)*fit;
      const high=viewY+(minY-viewY)*fit,low=viewY+(maxY-viewY)*fit;
      viewX+=(width-left-right)*.5*weight;
      viewY+=clamp(0,top-high,height-bottom-low)*weight;
    }
    const xs=2*focal/width,ys=2*focal/height;
    const shiftX=2*viewX/width-1,shiftY=1-2*viewY/height;
    const matrix=new Float32Array(16);
    // The CPU and vertex shader use the same projection for exact DOM label anchors.
    for(let i=0;i<3;i++) {
      matrix[i*4]=xs*right[i]+shiftX*forward[i];
      matrix[i*4+1]=ys*up[i]+shiftY*forward[i];
      matrix[i*4+2]=1.003*forward[i];
      matrix[i*4+3]=forward[i];
    }
    for(let row=0;row<4;row++)matrix[12+row]=
      -(matrix[row]*cam.x+matrix[4+row]*cam.y+matrix[8+row]*cam.z);
    matrix[14]-=.30;
    function project(x,y,z) {
      const dx=x-cam.x,dy=y-cam.y,dz=z-cam.z;
      const flat=dx*sy+dz*cy;
      const depth=Math.max(.6,flat*cp-dy*sp),f=focal/depth;
      return {x:viewX+(dx*cy-dz*sy)*f,y:viewY-(dy*cp+flat*sp)*f,depth,f};
    }
    return {matrix,cam,project,scale,follow};
  }

  const surfaceVertex=`
    attribute vec3 position, normal, material;
    attribute vec4 surface;
    uniform mat4 projection;
    varying vec3 world, direction, color;
    varying vec4 coating;
    void main(){
      world=position;direction=normal;color=material;coating=surface;
      gl_Position=projection*vec4(position,1.);
    }`;
  const surfaceFragment=`
    precision highp float;
    varying vec3 world,direction,color;
    varying vec4 coating;
    uniform vec3 eye;
    uniform vec2 viewport;
    uniform float progress,travel;
    void main(){
      vec3 n=normalize(direction), v=normalize(eye-world);
      float facing=max(0.,dot(n,v));
      vec3 r=2.*facing*n-v;
      float diffuse=clamp(dot(n,vec3(-.42,.85,-.32)),0.,1.);
      float softbox=pow(clamp(dot(r,vec3(-.35,.75,.56)),0.,1.),7.);
      float strip=pow(clamp(dot(r,vec3(.31,.79,.53)),0.,1.),32.);
      float light,gloss;
      if(coating.y>1.5){
        float pool=.55+.45*cos(world.x*.58+world.z*.22);
        float refl=(.74*r.x+.4*r.z-.12)/.075;
        light=coating.x*(.36+.61*diffuse+.25*pool);
        gloss=coating.z+.17*softbox*(.1+.9*pool)+.11*strip+.28*exp(-refl*refl)*(.16+.84*pool);
        if(coating.y>2.5){
          float offset=world.x-travel;
          light*=1.09-.23*smoothstep(-.20,.35,offset);
          gloss+=.85*(1.-smoothstep(.035,.12,abs(offset)));
        }
      }else{
        light=coating.x*(.22+.60*diffuse+.13*facing);
        gloss=coating.z+(coating.y>.5?.53*softbox+.31*strip+.09*(1.-facing):0.);
        if(coating.w>=0.){
          float active=max(0.,1.-abs(progress-coating.w));
          light+=.18+active*.36;gloss+=active*.27;
        }
      }
      float vignette=1.-.15*smoothstep(.30,.99,length((gl_FragCoord.xy/viewport-.5)*1.5));
      gl_FragColor=vec4((color*light+vec3(.902,.937,.992)*gloss)*vignette,1.);
    }`;
  const floorVertex=`
    attribute vec2 floorXZ; uniform mat4 projection;
    varying vec2 floorWorld;
    void main(){
      floorWorld=floorXZ;
      gl_Position=projection*vec4(floorXZ.x,0.,floorXZ.y,1.);
    }`;
  const floorFragment=`
    precision highp float;
    varying vec2 floorWorld;
    uniform sampler2D drawing;
    uniform vec2 viewport;
    uniform vec2 positionXZ;
    uniform float drawingExtent;
    uniform vec3 signalColor;
    void main(){
      vec2 uv=gl_FragCoord.xy/viewport;
      float light=.69+.41*max(0.,1.-length((uv-vec2(.42,.60))*1.3));
      float grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(25.123,78.321)))*23673.35)-.5;
      vec2 floorUV=(floorWorld+vec2(24.))/drawingExtent;
      float radius=length(floorWorld-positionXZ);
      float locator=1.-smoothstep(.018,.072,abs(radius-.85));
      gl_FragColor=vec4(texture2D(drawing,floorUV).rgb*light+grain*.012+signalColor*locator*.52,1.);
    }`;

  function gpuRenderer(gl,layout,model) {
    const resources=[];
    function buffer(target,data) {
      const b=gl.createBuffer();resources.push(()=>gl.deleteBuffer(b));
      gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b;
    }
    function shader(type,source) {
      const s=gl.createShader(type);resources.push(()=>gl.deleteShader(s));
      gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function program(vert,frag,attributes,uniforms) {
      const p=gl.createProgram();resources.push(()=>gl.deleteProgram(p));
      gl.attachShader(p,shader(gl.VERTEX_SHADER,vert));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,frag));
      gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
      const result={program:p};
      for(const a of attributes)result[a]=gl.getAttribLocation(p,a);
      for(const u of uniforms)result[u]=gl.getUniformLocation(p,u);
      return result;
    }
    function destroy(){while(resources.length)resources.pop()();}
    try {
      const object=program(surfaceVertex,surfaceFragment,["position","normal","material","surface"],
        ["projection","eye","progress","viewport","travel"]);
      const floor=program(floorVertex,floorFragment,["floorXZ"],["projection","drawing","viewport","positionXZ","signalColor","drawingExtent"]);
      const mesh=model.mesh;
      const wide=mesh.indices instanceof Uint32Array;
      if(wide&&!gl.getExtension("OES_element_index_uint"))throw new Error("Use the vector route for this track length");
      const indexType=wide?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT;
      const solid=buffer(gl.ARRAY_BUFFER,mesh.vertices);
      const indices=buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices);
      const far=Math.max(130,layout.ground.extent+60);
      const plane=buffer(gl.ARRAY_BUFFER,new Float32Array([-130,-130,-130,far,far,-130,far,far]));
      const drawing=gl.createTexture();resources.push(()=>gl.deleteTexture(drawing));
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,drawing);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,draftingSurface(layout,model));
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
      const pointers=[[object.position,3,0],[object.normal,3,12],[object.material,3,24],[object.surface,4,36]];
      function render(camera,progress) {
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
        gl.viewport(0,0,w,h);gl.clearColor(.08,.10,.13,1);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);gl.useProgram(floor.program);
        gl.uniformMatrix4fv(floor.projection,false,camera.matrix);gl.uniform2f(floor.viewport,w,h);
        gl.uniform1i(floor.drawing,0);
        gl.uniform2f(floor.positionXZ,camera.follow.x,camera.follow.z);
        gl.uniform1f(floor.drawingExtent,layout.ground.extent);
        const rgb=layout.railStyles[0].color;
        gl.uniform3f(floor.signalColor,rgb[0]/255,rgb[1]/255,rgb[2]/255);
        gl.bindBuffer(gl.ARRAY_BUFFER,plane);gl.enableVertexAttribArray(floor.floorXZ);
        gl.vertexAttribPointer(floor.floorXZ,2,gl.FLOAT,false,0,0);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disableVertexAttribArray(floor.floorXZ);
        gl.useProgram(object.program);gl.uniformMatrix4fv(object.projection,false,camera.matrix);
        gl.uniform3f(object.eye,camera.cam.x,camera.cam.y,camera.cam.z);
        gl.uniform2f(object.viewport,w,h);gl.uniform1f(object.progress,progress);
        gl.uniform1f(object.travel,camera.follow.x);
        gl.enable(gl.CULL_FACE);gl.frontFace(gl.CW);gl.bindBuffer(gl.ARRAY_BUFFER,solid);
        for(const [loc,size,offset] of pointers) {
          gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,52,offset);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
        gl.drawElements(gl.TRIANGLES,mesh.indices.length,indexType,0);
        for(const [loc] of pointers)gl.disableVertexAttribArray(loc);
      }
      return {render,destroy};
    } catch(error) {destroy();throw error;}
  }

  function mount(canvas,onStations,options={}) {
    if(!canvas)return null;
    const route=["prototype","fielding","software","dbs","urgent","services"].includes(options.route)?options.route:"mca";
    const count=Number.isSafeInteger(options.stopCount)&&options.stopCount>0?options.stopCount:3;
    const decisions=Array.from({length:count},(_,i)=>options.stopKinds?.[i]==="decision");
    const phases=route==="urgent" || route==="services" ? options.stopPhases||[] : [];
    const layout=routeLayout(route,count,decisions,phases);
    const modelKey=JSON.stringify([route,decisions,phases]);
    let progress=0,approach=0,width=1,height=1,pixelRatio=1,raf=0,destroyed=false;
    let gl=null,gpu=null,ctx=null,fallbackCanvas=null,vector=null;
    let lastPainted=null;
    function makeGpu() {
      if(!models.has(modelKey))models.set(modelKey,buildModel(layout));
      return gpuRenderer(gl,layout,models.get(modelKey));
    }
    try {
      gl=canvas.getContext("webgl",{alpha:false,antialias:true,depth:true,stencil:false,
        powerPreference:"low-power",preserveDrawingBuffer:false});
      if(gl && typeof gl.createShader!=="function")gl=null;
      if(gl)gpu=makeGpu();
    }catch {gpu=null;}
    function useFallback() {
      if(!ctx) {
        fallbackCanvas=gl?document.createElement("canvas"):canvas;
        if(fallbackCanvas!==canvas) {
          fallbackCanvas.setAttribute("aria-hidden","true");
          fallbackCanvas.className=canvas.className;
          fallbackCanvas.style.pointerEvents="none";
          canvas.insertAdjacentElement("afterend",fallbackCanvas);
        }
        ctx=fallbackCanvas.getContext("2d",{alpha:false});
      }
      if(fallbackCanvas!==canvas)fallbackCanvas.style.display="";
      if(ctx&&!vector)vector=vectorRoute(ctx,layout);
      return !!ctx;
    }
    if(!gpu&&!useFallback())return null;

    function draw() {
      raf=0;
      if(destroyed||width<2||height<2||lastPainted===progress)return;
      lastPainted=progress;
      const camera=makeCamera(layout,width,height,progress,approach);
      if(gpu)gpu.render(camera,progress);
      else if(vector)vector(camera,width,height,pixelRatio);
      if(onStations)onStations(layout.anchors.map(p=>camera.project(p.x,p.y,p.z)),width,height);
    }

    function schedule(){if(!raf&&!destroyed)raf=requestAnimationFrame(draw);}
    function resize() {
      const rect=canvas.getBoundingClientRect();
      const previousWidth=width,previousHeight=height,previousRatio=pixelRatio;
      width=rect.width;height=rect.height;
      pixelRatio=Math.min(window.devicePixelRatio||1,1.65,1600/Math.max(1,width));
      const w=Math.max(1,Math.round(width*pixelRatio)),h=Math.max(1,Math.round(height*pixelRatio));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      if(fallbackCanvas&&fallbackCanvas!==canvas&&(fallbackCanvas.width!==w||fallbackCanvas.height!==h)){
        fallbackCanvas.width=w;fallbackCanvas.height=h;
      }
      if(previousWidth!==width||previousHeight!==height||previousRatio!==pixelRatio)lastPainted=null;
      if(lastPainted!==progress)schedule();
    }
    function lost(event) {
      event.preventDefault();
      gpu=null;lastPainted=null;
      if(useFallback())resize();
    }
    function restored() {
      if(destroyed)return;
      try {
        gpu=makeGpu();
        if(fallbackCanvas&&fallbackCanvas!==canvas)fallbackCanvas.style.display="none";
      }catch {gpu=null;useFallback();}
      lastPainted=null;resize();
    }
    if(gl) {
      canvas.addEventListener("webglcontextlost",lost);
      canvas.addEventListener("webglcontextrestored",restored);
    }
    const observer=typeof ResizeObserver==="function"?new ResizeObserver(resize):null;
    if(observer)observer.observe(canvas);
    window.addEventListener("resize",resize);
    resize();
    return {
      setMapApproach(value) {
        const next=clamp(value,0,1);
        if(!Number.isFinite(next)||next===approach)return;
        approach=next;
        lastPainted=null;
        if(raf)cancelAnimationFrame(raf);
        draw();
      },
      setProgress(value,paintNow=false) {
        const next=Number(value);
        if(!Number.isFinite(next))return;
        const bounded=clamp(next,0,count-1);
        if(bounded===progress)return;
        progress=bounded;
        if(paintNow) {
          if(raf)cancelAnimationFrame(raf);
          draw();
        } else schedule();
      },
      destroy() {
        destroyed=true;
        if(observer)observer.disconnect();
        if(gl) {
          canvas.removeEventListener("webglcontextlost",lost);
          canvas.removeEventListener("webglcontextrestored",restored);
        }
        if(gpu)gpu.destroy();
        if(fallbackCanvas&&fallbackCanvas!==canvas)fallbackCanvas.remove();
        window.removeEventListener("resize",resize);
        if(raf)cancelAnimationFrame(raf);
      }
    };
  }
  window.AtlasRail={mount};
})();
