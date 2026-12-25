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
uniform vec4 gesture; // nod, arm emphasis, free foot pivot, grounded calf
uniform vec3 facial; // gaze horizontal/vertical and real audio energy
const vec2 DIM=vec2(1024.,1536.);
float bell(vec2 p,vec2 center,vec2 radius){vec2 q=(p-center)/radius;return exp(-dot(q,q)*2.);}
vec4 pix(vec2 p){return texture2D(portrait,clamp(p/DIM,0.,1.));}
float mask(vec2 p,vec2 center,vec2 radius){return 1.-smoothstep(.65,1.,length((p-center)/radius));}
float limb(vec2 p,vec2 a,vec2 b,float r){
 vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);
 return 1.-smoothstep(.44,1.,length(p-a-t*d)/r);
}
vec2 turn(vec2 p,vec2 pivot,float a){
 vec2 d=p-pivot;float c=cos(a),s=sin(a);return pivot+mat2(c,-s,s,c)*d;
}
void main(){
 vec2 p=uv*DIM;
 // Anatomical zones deform locally and decay to zero before the chair edges.
 // The seated pelvis and frame stay anchored; separate shoulders, elbows,
 // hands, crossed upper legs and ankles shift in the image plane.
 // Hips and chair are stable. Shared posture bends from the seated waist,
 // so shoulders, neck and head follow together rather than sliding apart.
 vec2 orig=p;
 // The unchanged chair/background and planted shoe need only one texture
 // sample. Branches are coherent image bands, avoiding per-pixel limb math.
 if(orig.x<150.||orig.x>900.||orig.y>1490.){gl_FragColor=pix(p);return;}
 if(orig.y<850.){
 float upper=mask(p,vec2(520.,369.),vec2(355.,481.))*(1.-smoothstep(660.,810.,p.y));
 float neck=mask(p,vec2(512.,280.),vec2(220.,285.));
 p=turn(p,vec2(518.,760.),bodyPose.x*.020*upper);
 p.x-=bodyPose.x*2.8*neck;
 if(orig.y>280.){
 float shoulderL=mask(orig,vec2(355.,442.),vec2(111.,147.));
 float shoulderR=mask(orig,vec2(686.,440.),vec2(110.,142.));
 float torso=mask(orig,vec2(519.,551.),vec2(150.,173.));
 float elbowL=limb(orig,vec2(325.,543.),vec2(304.,671.),66.);
 float elbowR=limb(orig,vec2(729.,526.),vec2(769.,655.),68.);
 float foreL=limb(orig,vec2(306.,674.),vec2(487.,739.),57.);
 float foreR=limb(orig,vec2(769.,655.),vec2(651.,748.),55.);
 float hands=mask(orig,vec2(578.,755.),vec2(127.,67.));
 p.y-=bodyPose.y*(5.2*shoulderL-4.7*shoulderR+2.1*torso);
 p.x-=bodyPose.y*(3.5*elbowL-3.5*elbowR);
 p.y-=bodyPose.z*(4.1*(foreL+foreR)+4.8*hands);
 p.x-=bodyPose.z*(2.8*(foreL+foreR)+3.3*hands);
 // Gentle resting-hand emphasis propagates from each elbow; hands overlap
 // in the original image and move together to preserve their silhouette.
 float arm=max(max(foreL,foreR),hands);
 p.y-=gesture.y*6.0*arm;p.x-=gesture.y*3.0*arm;
 }
 }
 // Crossed leg: proximal knee is the pivot; gradual arc through thigh,
 // shin and free heel. Other shoe remains planted; calf bends only slightly.
 if(orig.y>750.){
 float upperCross=mask(orig,vec2(554.,896.),vec2(97.,132.));
 float shin=limb(orig,vec2(555.,944.),vec2(663.,1216.),81.);
 float freeFoot=limb(orig,vec2(663.,1216.),vec2(751.,1437.),68.);
 float freeLeg=max(upperCross*.63,max(shin,freeFoot));
 p=turn(p,vec2(535.,838.),bodyPose.w*.013*freeLeg);
 p=turn(p,vec2(668.,1221.),gesture.z*.026*freeFoot);
 float calf=limb(orig,vec2(464.,1020.),vec2(329.,1326.),66.)*(1.-smoothstep(1270.,1390.,orig.y));
 p.x-=gesture.w*3.8*calf;p.y-=gesture.w*1.9*calf;
 }
 // Shoulder and torso breathing has local weights; the outer chair remains anchored.
 if(orig.y<740.){
 float breathing=bell(p,vec2(514.,510.),vec2(214.,210.))*(1.-smoothstep(600.,740.,p.y));
 p.y+=pose.z*3.2*breathing;p.x+=(p.x-514.)*pose.z*.0045*breathing;
 }
 // Neck-centered articulated image-plane head pose. Smooth spatial falloff into neck and hair.
 if(orig.y<490.){
 float w=bell(p,vec2(507.,208.),vec2(240.,243.))*(1.-smoothstep(295.,485.,p.y));
 vec2 pivot=vec2(515.,330.),q=p-pivot;
 p.y-=gesture.x*3.7*w;
 float ang=-pose.y*w,c=cos(ang),s=sin(ang);
 p=pivot+mat2(c,-s,s,c)*q;
 p.x-=pose.x*3.0*w;
 }
 // No facial math outside the finite facial area.
 if(p.y>365.||p.x<315.||p.x>685.){gl_FragColor=pix(p);return;}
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
 p.y=mouth.y+(p.y-mouth.y)/(1.+speech*.72*lip);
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
 float opening=1.-smoothstep(.72,1.,length(vec2(lipP.x/(21.+speech*3.),seam/(.42+speech*5.9))));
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
 const gesture=gl.getUniformLocation(program,"gesture"),bodyPose=gl.getUniformLocation(program,"bodyPose"),pose=gl.getUniformLocation(program,"pose"),facial=gl.getUniformLocation(program,"facial");
 return {render(p,f,b,g){gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform4fv(pose,p);gl.uniform4fv(bodyPose,b);gl.uniform3fv(facial,f);gl.uniform4fv(gesture,g);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);},dispose(){gl.deleteTexture(tex);gl.deleteBuffer(buf);gl.deleteProgram(program);gl.getExtension("WEBGL_lose_context")?.loseContext();}};
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function mountRoyePuppet(host,{profileHost,verifyPremium,assetPath="/private/royes.png",audio,getMotionState=()=>"idle",getTextActivity=()=>null,onReady=()=>{},onRelease=()=>{}}){
 if(typeof verifyPremium!=="function"||!host||!profileHost)throw Error("Verified host required");
 let speechActive=false,externalAudio=null,externalSource=null,externalAnalyser=null,externalSamples=null;
 let textReact=0;
 let motionTime=0,lastMotionFrame=null,react=0,attend=0,ponder=0;
 let generation=0,authorized=false,controller=null,objectURL="",cropURL="",canvas=null,renderer=null,raf=0,visible=true,checking=false,frameCount=0,audioCtx=null,analyser=null,samples=null,source=null,lastFrame=0,smoothed=0,snapshot={authorized:false,head:0,blink:0,mouth:0,breath:0,gaze:0,frames:0};
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const still=()=>authorized&&!document.hidden&&visible;
 function release(){
  speechActive=false;setSpeechAudio(null);react=attend=ponder=textReact=0;motionTime=0;lastMotionFrame=null;generation++;controller?.abort();controller=null;authorized=false;cancelAnimationFrame(raf);raf=0;renderer?.dispose();renderer=null;host.replaceChildren();profileHost.replaceChildren();canvas=null;audio?.pause();if(cropURL)URL.revokeObjectURL(cropURL);cropURL="";onRelease();if(objectURL)URL.revokeObjectURL(objectURL);objectURL="";snapshot={authorized:false,head:0,blink:0,mouth:0,breath:0,gaze:0,frames:frameCount};
 }
 function draw(t,staticPose=false){
  if(!renderer||!authorized)return;
  const dt=lastMotionFrame===null?0:clamp((t-lastMotionFrame)/1000,0,.18);
  lastMotionFrame=t;
  if(!staticPose)motionTime+=dt;
  const seconds=motionTime;
  let breath=0,yaw=0,head=0,blink=0,gaze=0,gazeY=0,energy=0,lean=0,shoulders=0,hands=0,legs=0,nod=0,arm=0,ankle=0,calf=0,visualSpeech=0,textPhase="idle";
  if(!staticPose){
   // Independent nonperiodic eased keyframes with a rest interval at each
   // end. No metronomic head/leg wobble. Motion is continuous across layouts.
   const ease=(v)=>v*v*v*(v*(v*6-15)+10);
   const drift=(rate,seed)=>{const x=seconds*rate+seed,n=Math.floor(x),u=clamp((x-n-.16)/.67,0,1);
    const val=i=>Math.sin(i*2.173+seed*8.317)*.72+Math.sin(i*4.37+seed*2.4)*.28;return val(n)+(val(n+1)-val(n))*ease(u)};
   const approach=(v,target,rate)=>v+(target-v)*(1-Math.exp(-dt*rate));
   const text=getTextActivity();textPhase=text?.phase||"idle";
   const phase=text?.phase||getMotionState();
   attend=approach(attend,phase==="listening"?1:0,3.1);
   ponder=approach(ponder,phase==="waiting"||phase==="thinking"?1:0,2.4);
   lean=drift(.28,2.8)*.92+attend*.15;
   shoulders=drift(.34,.8)*.88;hands=drift(.37,1.6)*.85;
   legs=drift(.29,3.9)*.88;ankle=drift(.48,1.4)*.78;calf=drift(.31,2.2)*.80;
   breath=Math.sin(seconds*1.39+.11*Math.sin(seconds*.21));
   yaw=drift(.43,1.9)*.72;head=drift(.31,4.7)*.020+ponder*.008;
   gaze=drift(.86,3.7)*.86;gazeY=drift(.63,6.2)*.51-ponder*.18;
   // Varied blink timing and fast closure/softer opening.
   const tBlink=seconds%8.71, blinkAt=3.05+.38*Math.sin(Math.floor(seconds/8.71)*2.8);
   const bDelta=tBlink-blinkAt;blink=Math.exp(-Math.pow(bDelta/(bDelta<0?.058:.096),2));
   nod=drift(.38,5.6)*.45+attend*.26;arm=drift(.47,2.3)*.55;
   if(analyser&&audio&&!audio.paused&&!audio.ended&&!audio.seeking&&audio.readyState>=2&&audioCtx?.state==="running"){
    analyser.getFloatTimeDomainData(samples);let mean=0;for(const x of samples)mean+=x*x;const rms=Math.sqrt(mean/samples.length);const measured=clamp((rms-.008)*5.4,0,1);smoothed+=(measured-smoothed)*(measured>smoothed?.48:.24);energy=smoothed;
   }else if(externalAnalyser&&externalAudio&&!externalAudio.paused&&!externalAudio.ended&&externalAudio.readyState>=2&&audioCtx?.state==="running"){
    externalAnalyser.getFloatTimeDomainData(externalSamples);let mean=0;for(const x of externalSamples)mean+=x*x;const measured=clamp((Math.sqrt(mean/externalSamples.length)-.008)*5.4,0,1);smoothed+=(measured-smoothed)*(measured>smoothed?.48:.24);energy=smoothed;
   }else if(speechActive){
    // Real utterance playback lifecycle only; gentle approximate mouth motion,
    // not a waveform measurement or phoneme synchronization.
    smoothed=0;energy=.19+.27*Math.abs(Math.sin(seconds*8.7)*Math.sin(seconds*3.1));
   }else smoothed=0;
   // Audio-driven speech has precedence. A verified, rendered text reply
   // has a short SILENT expression envelope (not audio or phoneme sync).
   // Awaiting a reply changes attentive posture only, never the mouth.
   if(textPhase==="text-reply"&&!speechActive&&!externalAudio&&!energy)visualSpeech=clamp(Number(text?.mouth)||0,0,.86);
   textReact=textPhase==="text-reply"?approach(textReact,visualSpeech,visualSpeech>textReact?5:3.5):0;
   // Audio gestures respond to actual playback; text gestures are separate.
   // The torso reacts more slowly than the lips.
   react=approach(react,energy,energy>react?4.2:2.4);
   const phrasing=.6+.4*drift(1.13,3.8);
   nod+=react*phrasing*.75+textReact*.76;arm+=react*phrasing*.78+textReact*.75;
   shoulders+=react*.23*drift(.85,7.2)+textReact*.37;lean+=react*.22+textReact*.32;hands+=textReact*.28;legs+=textReact*.21;ankle+=react*.24*drift(.54,4.1)+textReact*.32;
  }else {smoothed=0;react=attend=ponder=textReact=0;}
  renderer.render([yaw,head,breath,blink],[gaze,gazeY,Math.max(energy,visualSpeech)],[lean,shoulders,hands,legs],[nod,arm,ankle,calf]);frameCount++;snapshot={authorized,head,blink,mouth:Math.max(energy,visualSpeech),audioMouth:energy,visualSpeech,textPhase,textReact,breath,gaze,lean,shoulders,hands,legs,nod,arm,ankle,calf,react,attend,ponder,frames:frameCount};
 }
 function tick(t){raf=0;if(!still())return;if(reduced.matches){draw(t,true);return;}if(t-lastFrame>=1000/30-1){lastFrame=t;draw(t);}raf=requestAnimationFrame(tick);}
 function wake(){if(raf||!still()||!renderer)return;lastMotionFrame=null;raf=requestAnimationFrame(tick);}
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
 function clearTextReaction(){textReact=0;}
 function setSpeechActive(value){speechActive=value===true&&authorized;if(!speechActive){smoothed=0;react=0;}wake()}
 function setSpeechAudio(element){
  if(element===externalAudio)return;
  try{externalSource?.disconnect();externalAnalyser?.disconnect()}catch{}
  externalSource=null;externalAnalyser=null;externalSamples=null;externalAudio=null;smoothed=0;react=0;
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
 function pause(){audio?.pause();speechActive=false;smoothed=0;react=0;}
 const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);if(!visible){cancelAnimationFrame(raf);raf=0;}else wake()});observer.observe(host);
 function visibility(){if(document.hidden){cancelAnimationFrame(raf);raf=0;pause();}else{void sync();wake();}}
 function motion(){cancelAnimationFrame(raf);raf=0;if(authorized&&renderer){draw(performance.now(),true);wake();}}
 document.addEventListener("visibilitychange",visibility);reduced.addEventListener("change",motion);
 const timer=setInterval(()=>{if(!document.hidden)void sync();},60000);
 function destroy(){clearInterval(timer);observer.disconnect();document.removeEventListener("visibilitychange",visibility);reduced.removeEventListener("change",motion);release();audioCtx?.close();}
 void sync();return Object.freeze({sync,playSample,pause,setSpeechActive,setSpeechAudio,clearTextReaction,destroy,snapshot:()=>({...snapshot})});
}
