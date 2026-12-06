(() => {
  "use strict";
  const scene = document.querySelector("#atlas-map .map-scene");
  if (!scene) return;
  const modelURL = "data:image/png;base64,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";
  const routeIds = ["", "mca", "mta", "software", "dbs", "urgent", "services"];
  const poster = scene.querySelector(".overview-poster");
  const pins = [...scene.querySelectorAll("[data-map-route]")];
  const choices = [...document.querySelectorAll("[data-route-choice]")];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let canvas = scene.querySelector("canvas"), renderer, relief, fieldWidth, fieldHeight;
  let selected = "", frame = 0, last = 0, dirty = true, lost = false;
  let tiltX = 0, tiltY = 0, goalX = 0, goalY = 0;
  let journey = null;
  scene.dataset.overviewRenderer = "poster";

  const sample = (u,v) => {
    if (!relief) return 0;
    const x = Math.max(0,Math.min(fieldWidth-1,Math.floor(u*fieldWidth)));
    const y = Math.max(0,Math.min(fieldHeight-1,Math.floor(v*fieldHeight)));
    return relief[y*fieldWidth+x];
  };
  // Orthographic projection of the plate's registered depth field. Fade at
  // the frame edges so moving the viewpoint never reveals an empty border.
  function elevation(u,v) {
    return (sample(u,v)%32)/31 * (1-(2*u-1)**4) * (1-(2*v-1)**4);
  }
  function selectedRoute(id) {
    if (journey && journey.route !== id) return;
    if (selected===id) return;
    selected=id;
    scene.dataset.activeRoute=id;
    for (const pin of pins) pin.toggleAttribute("data-active",pin.dataset.mapRoute===id);
    for (const choice of choices) choice.classList.toggle("map-active",choice.dataset.routeChoice===id);
    dirty=true;
    schedule();
  }
  function schedule() { if (!frame && renderer && !lost) frame=requestAnimationFrame(draw); }
  function draw(now) {
    frame=0;
    if (lost) return;
    const t=motion.matches?1:1-Math.exp(-Math.min(50,last?now-last:16)/48);
    last=now;
    tiltX+=(goalX-tiltX)*t;
    tiltY+=(goalY-tiltY)*t;
    if (Math.abs(tiltX-goalX)<.003) tiltX=goalX;
    if (Math.abs(tiltY-goalY)<.003) tiltY=goalY;
    const width=scene.clientWidth,height=scene.clientHeight;
    const dpr=Math.min(devicePixelRatio||1,2,1840/Math.max(width,1));
    const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
    if (canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h;dirty=true;}
    renderer(w,h,tiltX,tiltY,routeIds.indexOf(selected),dirty);
    dirty=false;
    for (const pin of pins) {
      const z=elevation(parseFloat(pin.style.left)/100,parseFloat(pin.style.top)/100);
      pin.style.marginLeft=(tiltX*z*width*.012)+"px";
      pin.style.marginTop=(tiltY*z*height*.014)+"px";
    }
    if (tiltX!==goalX || tiltY!==goalY) schedule(); else last=0;
  }

  function grid(columns,rows) {
    const vertices=[],indices=[];
    for(let y=0;y<=rows;y++) for(let x=0;x<=columns;x++){
      const u=x/columns,v=y/rows;
      vertices.push(u,v,elevation(u,v));
      if(x<columns && y<rows){
        const i=y*(columns+1)+x;
        indices.push(i,i+1,i+columns+1,i+1,i+columns+2,i+columns+1);
      }
    }
    return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
  }
  function gpu(gl, photo) {
    const program=gl.createProgram();
    function shader(type,source){
      const object=gl.createShader(type);
      gl.shaderSource(object,source);gl.compileShader(object);
      if(!gl.getShaderParameter(object,gl.COMPILE_STATUS)) throw Error("Shader compilation failed");
      gl.attachShader(program,object);gl.deleteShader(object);
    }
    shader(gl.VERTEX_SHADER,`attribute vec3 vertex; uniform vec2 glance; varying vec2 uv;
      void main(){ uv=vertex.xy;vec2 p=uv+glance*vertex.z;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,-.3*vertex.z,1.); }`);
    shader(gl.FRAGMENT_SHADER,`precision mediump float; varying vec2 uv;uniform sampler2D enamel;uniform sampler2D material;uniform float active;
      void main(){vec3 c=texture2D(enamel,uv).rgb;float id=floor((texture2D(material,uv).r*255.+.5)/32.);
      if(active>.5){if(abs(id-active)<.25)c=mix(c,vec3(1.),.17);else c*=id>.5?.63:.88;}gl_FragColor=vec4(c,1.);}`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error("Shader link failed");
    gl.useProgram(program);
    const mesh=grid(144,96);
    const points=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,points);gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
    const loc=gl.getAttribLocation(program,"vertex");gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);
    const indices=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
    function texture(unit,name,filter) {
      gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.uniform1i(gl.getUniformLocation(program,name),unit);
    }
    texture(0,"enamel",gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,photo);
    texture(1,"material",gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,fieldWidth,fieldHeight,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,relief);
    const glance=gl.getUniformLocation(program,"glance"),active=gl.getUniformLocation(program,"active");
    return (w,h,x,y,id)=>{
      gl.viewport(0,0,w,h);gl.uniform2f(glance,x*.012,y*.014);gl.uniform1f(active,id);
      gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
    };
  }

  // A two-dimensional canvas can still project a coarse textured surface. The
  // texture and picking grid are local assets, including when opened from disk.
  function cpu(ctx,photo) {
    const mesh=grid(26,18),p=mesh.vertices;
    const skin=document.createElement("canvas");
    skin.width=Math.min(1024,photo.naturalWidth);skin.height=Math.round(skin.width*photo.naturalHeight/photo.naturalWidth);
    const paint=skin.getContext("2d"),mask=document.createElement("canvas");
    mask.width=fieldWidth;mask.height=fieldHeight;
    const masks=mask.getContext("2d"),colors=masks.createImageData(fieldWidth,fieldHeight);
    let previous=-1;
    return (w,h,x,y,id)=>{
      if(id!==previous){
        paint.drawImage(photo,0,0,skin.width,skin.height);
        if(id){
          for(let i=0;i<relief.length;i++){
            const code=relief[i]>>5,channel=code===id?255:0;
            colors.data.set([channel,channel,channel,code===id?43:code?94:31],4*i);
          }
          masks.putImageData(colors,0,0);paint.drawImage(mask,0,0,skin.width,skin.height);
        }
        previous=id;
      }
      ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(skin,0,0,w,h);
      if(!x && !y) return;
      // Affine map for each triangle; its determinant is the signed UV area.
      for(let i=0;i<mesh.indices.length;i+=3){
        const a=3*mesh.indices[i],b=3*mesh.indices[i+1],c=3*mesh.indices[i+2];
        const ux=p[b]-p[a],uy=p[b+1]-p[a+1],vx=p[c]-p[a],vy=p[c+1]-p[a+1];
        const dz1=p[b+2]-p[a+2],dz2=p[c+2]-p[a+2];
        if(!p[a+2]&&!dz1&&!dz2) continue;
        const det=ux*vy-vx*uy,du=(dz1*vy-dz2*uy)/det,dv=(ux*dz2-vx*dz1)/det;
        const ox=x*.012,oy=y*.014,base=p[a+2]-du*p[a]-dv*p[a+1];
        ctx.save();ctx.beginPath();
        ctx.moveTo(w*(p[a]+ox*p[a+2]),h*(p[a+1]+oy*p[a+2]));
        ctx.lineTo(w*(p[b]+ox*p[b+2]),h*(p[b+1]+oy*p[b+2]));
        ctx.lineTo(w*(p[c]+ox*p[c+2]),h*(p[c+1]+oy*p[c+2]));ctx.closePath();ctx.clip();
        ctx.setTransform(w*(1+ox*du)/skin.width,h*oy*du/skin.width,w*ox*dv/skin.height,h*(1+oy*dv)/skin.height,w*ox*base,h*oy*base);
        ctx.drawImage(skin,0,0);ctx.restore();
      }
    };
  }

  function atPointer(event) {
    const box=scene.getBoundingClientRect();
    const u=(event.clientX-box.left)/box.width,v=(event.clientY-box.top)/box.height;
    let depth=elevation(u,v);
    for(let i=0;i<2;i++) depth=elevation(u-tiltX*.012*depth,v-tiltY*.014*depth);
    return routeIds[sample(u-tiltX*.012*depth,v-tiltY*.014*depth)>>5] || "";
  }
  function rest() {goalX=goalY=0;schedule();}
  function focusedRoute(){
    const el=document.activeElement;
    return el?.dataset.mapRoute || el?.dataset.routeChoice || "";
  }
  function resetJourney() {
    if (!journey) return;
    cancelAnimationFrame(journey.frame);
    journey.layer.remove();
    journey.resolve();
    journey = null;
    delete scene.dataset.cameraTravel;
    selectedRoute(focusedRoute());
  }
  function travel(route, direction, options={}) {
    resetJourney();
    const backwards = direction === "return";
    const duration = options.duration ?? (backwards ? 640 : 900);
    selectedRoute(route);
    if (!routeIds.includes(route) || motion.matches || duration<=0 || document.hidden) {
      options.onFrame?.(1);
      return Promise.resolve();
    }
    const camera = window.atlasJourneyFrame?.create(route);
    if (!camera) return Promise.resolve();
    const bounds = scene.getBoundingClientRect(), started = performance.now();
    return new Promise(resolve => {
      const trip = {route, frame:0, layer:camera.element, resolve};
      journey = trip;
      scene.dataset.cameraTravel = direction;
      function tick(now) {
        const time = document.hidden || motion.matches ? 1 : Math.min(1,(now-started)/duration);
        const progress = backwards ? 1-time : time*(options.endPose ?? 1);
        camera.draw(progress, bounds);
        // Retain the named pins and hover lighting during the first few
        // frames, then let the full-viewport rail take over.
        camera.element.style.opacity = Math.min(1,progress*12);
        options.onFrame?.(time);
        if (time<1 && journey===trip) trip.frame=requestAnimationFrame(tick);
        else if (backwards) resetJourney();
        else resolve(); // Hold the shared end frame until navigation commits.
      }
      trip.finish = () => tick(started+duration);
      tick(started);
    });
  }
  window.atlasCamera = {
    depart: (route, options) => travel(route,"depart",options),
    returnToMap: (route, options) => travel(route,"return",options),
    reset: resetJourney,
  };
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden && journey){cancelAnimationFrame(journey.frame);journey.finish();}
  });
  scene.addEventListener("pointermove",event=>{
    if(event.pointerType==="touch" || journey) return;
    const box=scene.getBoundingClientRect();
    goalX=motion.matches?0:(2*(event.clientX-box.left)/box.width-1);
    goalY=motion.matches?0:(2*(event.clientY-box.top)/box.height-1);
    const hover=event.target.closest("[data-map-route]")?.dataset.mapRoute || atPointer(event);
    scene.style.cursor=hover?"pointer":"";
    selectedRoute(hover||focusedRoute());schedule();
  });
  scene.addEventListener("pointerleave",()=>{scene.style.cursor="";selectedRoute(focusedRoute());rest();});
  scene.addEventListener("click",event=>{
    if(event.defaultPrevented || event.target.closest("a") || event.button!==0 || event.altKey) return;
    const route=atPointer(event);
    const link=pins.find(pin=>pin.dataset.mapRoute===route);
    if(!link) return;
    if(event.ctrlKey || event.metaKey || event.shiftKey) window.open(link.href,"_blank","noopener");
    else link.click();
  });
  for(const link of [...pins,...choices]){
    const id=link.dataset.mapRoute||link.dataset.routeChoice;
    link.addEventListener("focus",()=>selectedRoute(id));
    link.addEventListener("blur",event=>selectedRoute(event.relatedTarget?.dataset?.mapRoute || event.relatedTarget?.dataset?.routeChoice || ""));
    link.addEventListener("pointerenter",event=>{if(event.pointerType!=="touch") selectedRoute(id);});
    link.addEventListener("pointerleave",()=>selectedRoute(focusedRoute()));
  }
  motion.addEventListener("change",()=>{if(motion.matches){tiltX=tiltY=0;rest();}});
  function imageAt(url) {const img=new Image();img.src=url;return img.decode().then(()=>img);}
  function localPhoto() {
    // An extracted Atlas can open directly from disk. Classic scripts can be
    // read there without a server, while uploaded WebGL textures need a clean
    // origin. Only file readers need this encoded copy of the same image.
    return new Promise((resolve,reject)=>{
      const loader=document.createElement("script");
      loader.src="assets/atlas-local-texture.js";
      loader.onload=()=>{
        const source=loader.dataset.texture;
        loader.remove();
        imageAt(source).then(resolve,reject);
      };
      loader.onerror=()=>{loader.remove();reject(Error("Local texture unavailable"));};
      document.head.append(loader);
    });
  }
  async function init(){
    const [model,photo]=await Promise.all([imageAt(modelURL),location.protocol==="file:"?localPhoto():poster.decode().then(()=>poster)]);
    const raw=document.createElement("canvas");
    fieldWidth=raw.width=model.naturalWidth;fieldHeight=raw.height=model.naturalHeight;
    const data=raw.getContext("2d",{willReadFrequently:true});data.drawImage(model,0,0);
    const channels=data.getImageData(0,0,fieldWidth,fieldHeight).data;
    relief=Uint8Array.from({length:fieldWidth*fieldHeight},(_,i)=>channels[i*4]);
    const gl=canvas.getContext("webgl",{alpha:false,antialias:false,powerPreference:"low-power"});
    if(gl){
      try{
        renderer=gpu(gl,photo);scene.dataset.overviewRenderer="webgl";
        canvas.addEventListener("webglcontextlost",event=>{
          event.preventDefault();lost=true;tiltX=tiltY=0;scene.dataset.overviewRenderer="poster";
          for(const pin of pins){pin.style.marginLeft="0";pin.style.marginTop="0";}
        });
        canvas.addEventListener("webglcontextrestored",()=>{
          try{renderer=gpu(gl,photo);lost=false;dirty=true;scene.dataset.overviewRenderer="webgl";schedule();}
          catch{scene.dataset.overviewRenderer="poster";}
        });
      }catch{
        const fresh=canvas.cloneNode(false);canvas.replaceWith(fresh);canvas=fresh;
      }
    }
    if(!renderer){
      const context=canvas.getContext("2d");
      if(!context) return;
      renderer=cpu(context,photo);scene.dataset.overviewRenderer="canvas";
    }
    new ResizeObserver(()=>{dirty=true;schedule();}).observe(scene);
    schedule();
  }
  init().catch(()=>{scene.dataset.overviewRenderer="poster";});
})();
