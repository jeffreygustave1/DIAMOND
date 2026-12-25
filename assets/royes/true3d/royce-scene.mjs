import * as THREE from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {parseVirtualActivity,phaseOf,clamp,ease} from './actions.mjs';
const modelBuffers=new Map();
export function clearModelCache(){modelBuffers.clear();}
async function loadPrivateModel(url){if(!modelBuffers.has(url)){let pending=fetch(url,{credentials:"same-origin",cache:"no-store"}).then(async response=>{if(!response.ok)throw Error("Premium 3D model unavailable");const data=await response.arrayBuffer();if(data.byteLength<12||new DataView(data).getUint32(0,true)!==0x46546c67)throw Error("Invalid 3D model");return data;}).catch(error=>{if(modelBuffers.get(url)===pending)modelBuffers.delete(url);throw error;});modelBuffers.set(url,pending);}return modelBuffers.get(url);}
export async function mountRoyceScene(target,{mini=false,modelURL="/api/royes/model",modelData=null,onFrame=null}={}){
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(1.5,devicePixelRatio||1));renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.domElement.style.cssText='display:block;width:100%;height:100%';renderer.domElement.setAttribute('aria-label','ROYCE real articulated 3D prototype');
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.025,20);
 const world=new THREE.HemisphereLight(0xfff8ec,0x494555,2.0);scene.add(world);
 for(const [color,power,pos] of [[0xffead7,2.4,[-2,3,4]],[0xcfe0ff,1.1,[2,2,3]],[0xffffff,1.7,[0,4,-3]]]){let light=new THREE.DirectionalLight(color,power);light.position.set(...pos);scene.add(light)}
 const gltf=await (modelData instanceof ArrayBuffer?Promise.resolve(modelData):loadPrivateModel(modelURL)).then(data=>new GLTFLoader().parseAsync(data.slice(0),"")).catch(err=>{renderer.dispose();renderer.forceContextLoss?.();throw err});
 const person=gltf.scene;scene.add(person);person.position.y=-.43;scene.updateMatrixWorld(true);
 const boneNames=['Hips','Spine','Chest','Neck','Head','ShoulderL','UpperArmL','ForearmL','HandL','ShoulderR','UpperArmR','ForearmR','HandR','ThighL','ShinL','FootL','ThighR','ShinR','FootR'];
 const bones=new Map(),base=new Map(),worldQ=new Map();
 for(const n of boneNames){const b=person.getObjectByName(n);if(!b?.isBone)throw Error('Missing skeleton joint '+n);bones.set(n,b);base.set(n,b.quaternion.clone());worldQ.set(n,b.getWorldQuaternion(new THREE.Quaternion()).invert())}
 const X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0),BZ=new THREE.Vector3(0,0,-1);
 const targetRot=(name,axis,deg)=>base.get(name).clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis.clone().applyQuaternion(worldQ.get(name)).normalize(),THREE.MathUtils.degToRad(deg)));
 function setPose(t,activity,progress){
  const poses=new Map(boneNames.map(n=>[n,base.get(n).clone()]));
  const put=(n,axis,angle)=>poses.set(n,targetRot(n,axis,angle));
  // Stable chair pose; articulate thighs, shins, and shoulders instead of moving entire raster/canvas.
  put('ThighL',X,-80);put('ThighR',X,-80);put('ShinL',X,80);put('ShinR',X,80);
  put('UpperArmL',BZ,-68);put('UpperArmR',BZ,68);put('ForearmL',X,-29);put('ForearmR',X,-29);
  const active=activity!=='idle'&&activity!=='complete';
  put('Head',Y,manualYaw!==null?manualYaw:active? -6+5*Math.sin(t*.9):6*Math.sin(t*.43)+3*Math.sin(t*.17));
  put('Neck',X,active?7:conversationState==='thinking'?-3:conversationState==='speaking'?1+3*conversationEnergy:conversationState==='listening'?2:2*Math.sin(t*.55));put('Chest',X,active?3:.55*Math.sin(t*1.2));put('Spine',Y,active?0:1.2*Math.sin(t*.28));
  if(active){const a=ease(Math.min(1,progress*4)),wave=activity==='art'?6*Math.sin(t*5):9*Math.sin(t*3);
    put('UpperArmR',BZ,68-19*a);put('ForearmR',X,-29-44*a+wave);put('HandR',Y,wave*.8);put('UpperArmL',BZ,-68+9*a);put('ForearmL',X,-29-15*a);
  }
  return poses;
 }
 const furn=new THREE.Group();scene.add(furn);
 const material=(color,roughness=.65,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
 const black=material(0x15161a),silver=material(0xbab5a9,.25,.8),tableMat=new THREE.MeshPhysicalMaterial({color:0xe5f4f3,transparent:true,opacity:.28,roughness:.12,metalness:.08,depthWrite:false});
 function box(w,h,d,mat,x,y,z,parent=furn){let m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);parent.add(m);return m}
 function cyl(rt,rb,h,mat,x,y,z,parent){let m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,40),mat);m.position.set(x,y,z);parent.add(m);return m}
 box(.80,.11,.64,black,0,.42,-.10);box(.78,.75,.10,black,0,.77,-.40);
 box(1.34,.045,.64,tableMat,0,.82,.51);for(let x of [-.60,.60])box(.035,.80,.05,silver,x,.41,.53);
 const cooking=new THREE.Group(),art=new THREE.Group(),finished=new THREE.Group();furn.add(cooking,art,finished);
 box(.35,.035,.33,black,.12,.86,.52,cooking);
 const potMat=material(0x6f7780,.25,.65),pot=cyl(.135,.13,.15,potMat,.12,.945,.52,cooking);const waterMat=material(0xceb17c,.42);cyl(.117,.117,.008,waterMat,.12,1.025,.52,cooking);
 box(.12,.025,.025,potMat,.30,.98,.52,cooking);
 const spoon=cyl(.009,.009,.21,material(0xc2a482),.12,1.10,.52,cooking);spoon.rotation.z=.35;
 const bowl=cyl(.128,.09,.045,material(0xf2eee4),-.29,.87,.52,finished);
 const noodles=new THREE.Group(),carrots=new THREE.Group(),eggs=new THREE.Group();finished.add(noodles,carrots,eggs);
 for(let i=0;i<12;i++){const m=new THREE.Mesh(new THREE.TorusGeometry(.033+(i%3)*.009,.004,8,28),material(0xf0cc75,.6));m.rotation.x=Math.PI/2;m.position.set(-.29+Math.sin(i)*.055,.903+(i%3)*.008,.52+Math.cos(i)*.052);noodles.add(m)}
 for(let i=0;i<7;i++){let m=cyl(.019,.019,.042,material(0xf28726),-.29+Math.sin(i)*.05,.91,.52+Math.cos(i)*.05,carrots);m.rotation.x=1.1+i*.2}
 for(let i=0;i<3;i++){let m=new THREE.Mesh(new THREE.SphereGeometry(.03,24,12),material(0xf7f2e5));m.scale.set(1,1.4,1);m.position.set(-.29+(i-1)*.06,.93,.52);eggs.add(m)}
 const page=box(.25,.006,.33,material(0xfffdf7),.10,.852,.52,art);const pen=cyl(.005,.006,.16,material(0x263153),.14,.88,.51,art);pen.rotation.z=.95;
 const path=new THREE.CurvePath();const points=[];for(let i=0;i<=120;i++){const a=i/120*Math.PI*4;points.push(new THREE.Vector3(.10+.077*Math.sin(a),.856,.52+.114*Math.cos(1.5*a)))}
 const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x294c82}));line.geometry.setDrawRange(0,0);art.add(line);
 let action=null,started=0,manualYaw=null,disposed=false,raf=0,last=performance.now(),conversationState='idle',conversationEnergy=0;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function resize(){const w=Math.max(1,target.clientWidth),h=Math.max(1,target.clientHeight),a=w/h,span=mini?.52:1.67;const v=Math.max(span,(mini?.38:1.35)/a);camera.left=-a*v/2;camera.right=a*v/2;camera.top=v/2;camera.bottom=-v/2;camera.position.set(0,mini?1.22:1.40,3.7);camera.lookAt(0,mini?1.22:.78,0);camera.updateProjectionMatrix();renderer.setSize(w,h,false);furn.visible=!mini}
 const observer=new ResizeObserver(resize);observer.observe(target);resize();target.appendChild(renderer.domElement);
 // Bounded two-bone CCD for virtual hand contact. It changes real bones, not the canvas.
 function alignRightHand(goal,dt){const hand=bones.get('HandR');for(let pass=0;pass<3;pass++)for(const name of ['ForearmR','UpperArmR']){const b=bones.get(name),p=b.getWorldPosition(new THREE.Vector3()),a=hand.getWorldPosition(new THREE.Vector3()).sub(p),v=goal.clone().sub(p);if(a.lengthSq()<1e-7||v.lengthSq()<1e-7)continue;a.normalize();v.normalize();let axis=new THREE.Vector3().crossVectors(a,v);if(axis.lengthSq()<1e-8)continue;axis.normalize();let angle=Math.min(.16,Math.acos(THREE.MathUtils.clamp(a.dot(v),-1,1)))*(1-Math.exp(-30*dt));let delta=new THREE.Quaternion().setFromAxisAngle(axis,angle);let parent=b.parent.getWorldQuaternion(new THREE.Quaternion());b.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent));scene.updateMatrixWorld(true);}}
 function tick(now){if(disposed)return;if(document.hidden||!target.getClientRects().length){last=now;raf=requestAnimationFrame(tick);return;}const t=now/1000,dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;let phase=phaseOf(action,reduced.matches?99:(now-started)/1000);let kind=action==='art'?'art':phase.phase;
 cooking.visible=!!action&&action!=='art'&&phase.phase!=='complete';finished.visible=!!action&&action!=='art'&&phase.phase==='complete';art.visible=action==='art';noodles.visible=action==='noodles';carrots.visible=action==='carrot';eggs.visible=action==='eggs';
 if(cooking.visible){spoon.position.x=.12+.045*Math.sin(t*4);spoon.position.z=.52+.045*Math.cos(t*4);spoon.rotation.z=.3+.22*Math.sin(t*4)}
 if(art.visible){let count=Math.floor(points.length*clamp((phase.progress-.12)/.74,0,1));line.geometry.setDrawRange(0,Math.max(1,count));let p=points[Math.min(points.length-1,count)];pen.position.set(p.x,.88,p.z)}
 const desired=setPose(reduced.matches?0:t,phase.phase==='complete'?'complete':kind,phase.progress);
 for(const [name,q] of desired){bones.get(name).quaternion.slerp(q,reduced.matches?1:1-Math.exp(-8*dt))}
 scene.updateMatrixWorld(true);if(!reduced.matches&&phase.phase!=='complete'&&action){const grip=(action==='art'?pen:spoon).getWorldPosition(new THREE.Vector3());alignRightHand(grip,dt);}renderer.render(scene,camera);try{onFrame?.(renderer.domElement)}catch{}raf=requestAnimationFrame(tick)
 }
 raf=requestAnimationFrame(tick);
 return {setState(state,actualAudioEnergy=0){conversationState=state;conversationEnergy=state==='speaking'?clamp(actualAudioEnergy,0,1):0;},command(text){const k=parseVirtualActivity(text);if(!k)return {accepted:false,reason:'Only virtual noodles, carrots, boiled eggs, drawing, or cancel are supported.'};if(k==='cancel'){action=null;started=0;return {accepted:true,activity:null}};action=k;started=performance.now();return {accepted:true,activity:k,virtual:true}},setMini(v){mini=Boolean(v);resize()},look(deg){manualYaw=Number.isFinite(deg)?clamp(deg,-28,28):null},destroy(){disposed=true;cancelAnimationFrame(raf);observer.disconnect();scene.traverse(o=>{o.geometry?.dispose();if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose()}});renderer.dispose();renderer.forceContextLoss?.();renderer.domElement.remove()}};
}
