/* Original, private image-based 2D articulated character. No face synthesis,
   camera/microphone access, external models, or approximate "3D" claims.
   A host must provide real server authorization and revocation. */
const EXACT_SHA="40ce40794389e82c3f9e29c6913914179115eff62f80e85063127ce417dbcef0";
const VERT=`attribute vec2 position;varying vec2 uv;void main(){uv=vec2(position.x*.5+.5,.5-position.y*.5);gl_Position=vec4(position,0.,1.);}`;
const FRAG=`
precision highp float;
varying vec2 uv;
uniform sampler2D portrait;
uniform vec4 pose; // yaw, tilt radians, breath, blink
uniform vec4 bodyPose; // torso lean, shoulder shift, hands rest, ankles flex
uniform vec3 facial; // gaze horizontal/vertical and real audio energy
const vec2 DIM=vec2(1024.,1536.);
float bell(vec2 p,vec2 center,vec2 radius){vec2 q=(p-center)/radius;return exp(-dot(q,q)*2.);}
vec4 pix(vec2 p){return texture2D(portrait,clamp(p/DIM,0.,1.));}
float mask(vec2 p,vec2 center,vec2 radius){return 1.-smoothstep(.65,1.,length((p-center)/radius));}
void main(){
 vec2 p=uv*DIM;
 // Anatomical zones deform locally and decay to zero before the chair edges.
 // The seated pelvis and frame stay anchored; separate shoulders, elbows,
 // hands, crossed upper legs and ankles shift in the image plane.
 float shoulderL=mask(p,vec2(378.,438.),vec2(106.,122.));
 float shoulderR=mask(p,vec2(660.,442.),vec2(107.,124.));
 float torso=mask(p,vec2(526.,558.),vec2(126.,139.));
 float elbowL=mask(p,vec2(310.,653.),vec2(57.,85.));
 float elbowR=mask(p,vec2(773.,651.),vec2(59.,82.));
 float forearms=mask(p,vec2(479.,720.),vec2(128.,41.));
 float fingers=mask(p,vec2(596.,768.),vec2(92.,54.));
 float lap=mask(p,vec2(510.,862.),vec2(152.,62.));
 float upperCross=mask(p,vec2(586.,948.),vec2(66.,111.));
 float lowerCross=mask(p,vec2(623.,1107.),vec2(59.,83.));
 float otherShin=mask(p,vec2(412.,1175.),vec2(63.,117.));
 float ankleL=mask(p,vec2(319.,1390.),vec2(41.,99.));
 float ankleR=mask(p,vec2(704.,1329.),vec2(42.,95.));
 p.x-=bodyPose.x*(4.2*torso+3.4*shoulderL+3.4*shoulderR);
 p.y-=bodyPose.y*(4.8*shoulderL-3.7*shoulderR+2.0*torso);
 p.x-=bodyPose.y*(3.8*elbowL-3.4*elbowR);
 p.y-=bodyPose.z*(4.0*forearms+5.2*fingers);
 p.x-=bodyPose.z*(2.7*forearms+3.5*fingers);
 p.y-=bodyPose.w*(3.1*lap+4.0*upperCross+3.2*lowerCross-2.2*otherShin);
 p.x-=bodyPose.w*(3.0*upperCross+4.7*lowerCross-4.0*otherShin+4.1*ankleR-4.0*ankleL);
 p.y-=bodyPose.w*(2.6*ankleL-3.1*ankleR);
 // Shoulder and torso breathing has local weights; the outer chair remains anchored.
 float breathing=bell(p,vec2(514.,510.),vec2(214.,210.))*(1.-smoothstep(600.,740.,p.y));
 p.y+=pose.z*2.1*breathing;p.x+=(p.x-514.)*pose.z*.0035*breathing;
 // Neck-centered articulated image-plane head pose. Smooth spatial falloff into neck and hair.
 float w=bell(p,vec2(507.,208.),vec2(240.,243.))*(1.-smoothstep(295.,485.,p.y));
 vec2 pivot=vec2(515.,330.),q=p-pivot;
 float ang=-pose.y*w,c=cos(ang),s=sin(ang);
 p=pivot+mat2(c,-s,s,c)*q;
 p.x-=pose.x*3.0*w;
 // Small face yaw distortion moves the visible features without panning the body.
 float face=bell(p,vec2(500.,202.),vec2(92.,126.));
 p.x+=(p.x-500.)*pose.x*.011*face;
 vec2 e1=vec2(451.,169.),e2=vec2(523.,158.);
 float eye1=mask(p,e1,vec2(20.0,11.6)),eye2=mask(p,e2,vec2(20.0,11.6));
 p.x-=facial.x*1.45*(eye1+eye2)*(1.-pose.w);
 p.y-=facial.y*.8*(eye1+eye2)*(1.-pose.w);
 // Lip articulation is bounded and derives only from actual measured playback.
 vec2 mouth=vec2(494.,232.);
 float speech=clamp(facial.z,0.,1.),lip=bell(p,mouth,vec2(43.,19.));
 p.y=mouth.y+(p.y-mouth.y)/(1.+speech*.53*lip);
 vec4 color=pix(p);
 // Brief blink closes eyelids locally inside the glasses. Sample existing
 // surrounding skin color; do not alter the rest of the face or lens frame.
 float blink=pose.w;
 vec2 eye=(eye1>eye2)?e1:e2;
 float eMask=max(eye1,eye2),close=smoothstep(.12,.96,blink);
 if(eMask>.001 && close>.001){
  vec2 ep=p-eye;
  vec4 lid=pix(vec2(p.x,eye.y+14.+ep.y*.10));
  float lash=exp(-pow((ep.y-(1.0+ep.x*ep.x*.006))/1.05,2.0));
  lid.rgb=mix(lid.rgb,vec3(.22,.105,.067),lash*.72);
  color=mix(color,lid,eMask*close*.98);
 }
 // A subtle opening on the existing lip seam, not an invented talking face.
 // No mouth motion in the absence of actual playing audio or on reduced motion.
 vec2 lipP=p-mouth;float seam=lipP.y+lipP.x*.085-1.0;
 float opening=1.-smoothstep(.72,1.,length(vec2(lipP.x/(21.+speech*3.),seam/(.42+speech*4.7))));
 float audible=smoothstep(.07,.30,speech);
 color.rgb=mix(color.rgb,pix(vec2(494.,233.)).rgb*.38,opening*audible*.87);
 gl_FragColor=color;
}
`;
function shader(gl,type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
function setup(canvas,image){
 const gl=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true,powerPreference:"low-power"});if(!gl)throw Error("WebGL unavailable");
 const program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,VERT));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const a=gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 const bodyPose=gl.getUniformLocation(program,"bodyPose"),pose=gl.getUniformLocation(program,"pose"),facial=gl.getUniformLocation(program,"facial");
 return {render(p,f,b){gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform4fv(pose,p);gl.uniform4fv(bodyPose,b);gl.uniform3fv(facial,f);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);},dispose(){gl.deleteTexture(tex);gl.deleteBuffer(buf);gl.deleteProgram(program);gl.getExtension("WEBGL_lose_context")?.loseContext();}};
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function mountRoyePuppet(host,{profileHost,verifyPremium,assetPath="/private/royes.png",audio,onReady=()=>{},onRelease=()=>{}}){
 if(typeof verifyPremium!=="function"||!host||!profileHost)throw Error("Verified host required");
 let speechActive=false,externalAudio=null,externalSource=null,externalAnalyser=null,externalSamples=null;
 let generation=0,authorized=false,controller=null,objectURL="",cropURL="",canvas=null,renderer=null,raf=0,visible=true,checking=false,frameCount=0,audioCtx=null,analyser=null,samples=null,source=null,lastFrame=0,smoothed=0,snapshot={authorized:false,head:0,blink:0,mouth:0,breath:0,gaze:0,frames:0};
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const still=()=>authorized&&!document.hidden&&visible;
 function release(){
  speechActive=false;setSpeechAudio(null);generation++;controller?.abort();controller=null;authorized=false;cancelAnimationFrame(raf);raf=0;renderer?.dispose();renderer=null;host.replaceChildren();profileHost.replaceChildren();canvas=null;audio?.pause();if(cropURL)URL.revokeObjectURL(cropURL);cropURL="";onRelease();if(objectURL)URL.revokeObjectURL(objectURL);objectURL="";snapshot={authorized:false,head:0,blink:0,mouth:0,breath:0,gaze:0,frames:frameCount};
 }
 function draw(t,staticPose=false){
  if(!renderer||!authorized)return;
  const seconds=t/1000;
  let breath=0,yaw=0,head=0,blink=0,gaze=0,gazeY=0,energy=0,lean=0,shoulders=0,hands=0,legs=0;
  if(!staticPose){
   // Independent slow, eased posture changes with restful pauses.
   const ease=x=>Math.sin(x)*(.72+.28*Math.sin(x)*Math.sin(x));
   lean=ease(seconds*.22);shoulders=ease(seconds*.31+.7);hands=ease(seconds*.37+1.8);legs=ease(seconds*.19+2.1);
   breath=Math.sin(seconds*.77);yaw=Math.sin(seconds*.48)*.72+Math.sin(seconds*.19)*.28;head=Math.sin(seconds*.42)*.011+Math.sin(seconds*.17)*.005;
   const cycle=seconds%5.8;blink=Math.exp(-Math.pow((cycle-3.5)/.082,2.0));gaze=Math.sin(seconds*.59)*.8;gazeY=Math.sin(seconds*.37)*.42;
   if(analyser&&audio&&!audio.paused&&!audio.ended&&!audio.seeking&&audio.readyState>=2&&audioCtx?.state==="running"){
    analyser.getFloatTimeDomainData(samples);let mean=0;for(const x of samples)mean+=x*x;const rms=Math.sqrt(mean/samples.length);const measured=clamp((rms-.008)*5.4,0,1);smoothed+=(measured-smoothed)*(measured>smoothed?.48:.24);energy=smoothed;
   }else if(externalAnalyser&&externalAudio&&!externalAudio.paused&&!externalAudio.ended&&externalAudio.readyState>=2&&audioCtx?.state==="running"){
    externalAnalyser.getFloatTimeDomainData(externalSamples);let mean=0;for(const x of externalSamples)mean+=x*x;const measured=clamp((Math.sqrt(mean/externalSamples.length)-.008)*5.4,0,1);smoothed+=(measured-smoothed)*(measured>smoothed?.48:.24);energy=smoothed;
   }else if(speechActive){
    // Real utterance playback lifecycle only; gentle approximate mouth motion,
    // not a waveform measurement or phoneme synchronization.
    smoothed=0;energy=.19+.27*Math.abs(Math.sin(seconds*8.7)*Math.sin(seconds*3.1));
   }else smoothed=0;
  }else smoothed=0;
  renderer.render([yaw,head,breath,blink],[gaze,gazeY,energy],[lean,shoulders,hands,legs]);frameCount++;snapshot={authorized,head,blink,mouth:energy,breath,gaze,lean,shoulders,hands,legs,frames:frameCount};
 }
 function tick(t){raf=0;if(!still())return;if(reduced.matches){draw(t,true);return;}if(t-lastFrame>=1000/24){lastFrame=t;draw(t);}raf=requestAnimationFrame(tick);}
 function wake(){if(raf||!still()||!renderer)return;raf=requestAnimationFrame(tick);}
 async function sync(){
  if(checking)return;checking=true;const at=generation;
  try{
   const has=await verifyPremium();
   if(at!==generation)return;
   if(has!==true){release();return;}
   if(authorized&&renderer){wake();return;}
   authorized=true;const epoch=++generation;controller=new AbortController();
   const r=await fetch(assetPath,{credentials:"same-origin",cache:"no-store",redirect:"error",signal:controller.signal});if(!r.ok||r.headers.get("content-type")?.split(";")[0]!=="image/png")throw Error("Private portrait unavailable");
   const bytes=await r.arrayBuffer(),digest=[...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(x=>x.toString(16).padStart(2,"0")).join("");
   if(digest!==EXACT_SHA||epoch!==generation||await verifyPremium()!==true)throw Error("Asset or entitlement changed");
   if(epoch!==generation)return;
   objectURL=URL.createObjectURL(new Blob([bytes],{type:"image/png"}));const img=new Image();img.src=objectURL;await img.decode();if(epoch!==generation)return;
   canvas=document.createElement("canvas");canvas.setAttribute("aria-hidden","true");const vw=Math.max(384,Math.min(768,Math.round(Math.min(host.clientWidth||512,(host.clientHeight||768)*2/3)*1.25)));canvas.width=vw;canvas.height=Math.round(vw*1.5);canvas.className="royes-exact-puppet";host.append(canvas);
   renderer=setup(canvas,img);const crop=document.createElement("canvas");crop.width=crop.height=384;crop.getContext("2d").drawImage(img,337,44,358,358,0,0,384,384);const blob=await new Promise(resolve=>crop.toBlob(resolve,"image/png"));if(epoch!==generation)return;if(!blob)throw Error("Crop failed");cropURL=URL.createObjectURL(blob);const profile=new Image();profile.src=cropURL;profile.alt="";profile.className="royes-profile-crop";profileHost.append(profile);
   draw(performance.now(),true);onReady(cropURL);wake();
  }catch{if(at===generation||authorized)release();}
  finally{checking=false;}
 }
 async function playSample(){
  if(!authorized||await verifyPremium()!==true||!audio){release();return false;}
  try{audioCtx??=new AudioContext();await audioCtx.resume();if(!source){source=audioCtx.createMediaElementSource(audio);analyser=audioCtx.createAnalyser();analyser.fftSize=1024;source.connect(analyser);analyser.connect(audioCtx.destination);samples=new Float32Array(analyser.fftSize);}
   await audio.play();return true;
  }catch{return false;}
 }
 function setSpeechActive(value){speechActive=value===true&&authorized;if(!speechActive)smoothed=0;wake()}
 function setSpeechAudio(element){
  if(element===externalAudio)return;
  try{externalSource?.disconnect();externalAnalyser?.disconnect()}catch{}
  externalSource=null;externalAnalyser=null;externalSamples=null;externalAudio=null;smoothed=0;
  if(!authorized||!element||element.tagName!=="AUDIO")return;
  externalAudio=element;
  try{audioCtx??=new AudioContext();const context=audioCtx;
   // Never reroute a playing element into a suspended context (which could
   // silence audible playback when the browser denies AudioContext resume).
   void context.resume().then(()=>{
    if(!authorized||externalAudio!==element||context.state!=="running")return;
    try{const input=context.createMediaElementSource(element);const meter=context.createAnalyser();meter.fftSize=1024;input.connect(meter);meter.connect(context.destination);externalSource=input;externalAnalyser=meter;externalSamples=new Float32Array(meter.fftSize);}catch{}
   }).catch(()=>{});
  }catch{}
 }
 function pause(){audio?.pause();speechActive=false;smoothed=0;}
 const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);if(!visible){cancelAnimationFrame(raf);raf=0;}else wake()});observer.observe(host);
 function visibility(){if(document.hidden){cancelAnimationFrame(raf);raf=0;pause();}else{void sync();wake();}}
 function motion(){cancelAnimationFrame(raf);raf=0;if(authorized&&renderer){draw(performance.now(),true);wake();}}
 document.addEventListener("visibilitychange",visibility);reduced.addEventListener("change",motion);
 const timer=setInterval(()=>{if(!document.hidden)void sync();},60000);
 function destroy(){clearInterval(timer);observer.disconnect();document.removeEventListener("visibilitychange",visibility);reduced.removeEventListener("change",motion);release();audioCtx?.close();}
 void sync();return Object.freeze({sync,playSample,pause,setSpeechActive,setSpeechAudio,destroy,snapshot:()=>({...snapshot})});
}
