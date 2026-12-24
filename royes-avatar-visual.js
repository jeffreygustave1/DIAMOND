/* ROYCE Premium visual adapter: exact portrait fallback, lazy private real 3D. */
(function(){
"use strict";
const base=document.currentScript?.src||window.location.href;
const source=new URL("assets/royes/portrait-default.png",base).href;
const moduleURL=new URL("assets/royes/true3d/royce-scene.mjs?v=1",base).href;
const modelURL=new URL("api/royes/model",base).href;
const mounts=new WeakMap(),active=new Set();const states=new Set(["idle","listening","thinking","speaking","happy","muted"]);
const actions=new Set(["cook noodles","make noodles","cook carrot","cook carrots","boil eggs","boil egg","do artwork","draw artwork","draw a picture","draw","stop","cancel","stop cooking","stop drawing"]);
let entitled=false,modulePromise=null;
const recognize=text=>actions.has(String(text??"").toLowerCase().trim().replace(/^(?:royce|royes)[,:\s]+/,"").replace(/[.!?]+$/,"").replace(/^please\s+/,"").replace(/^can you\s+/,""));
function mode(target){if(target.id==="royesChatBackdrop")return "full";if(target.closest?.(".royes-floating"))return "mini";return "still";}
function permitted(){return entitled&&!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches&&!window.navigator?.connection?.saveData;}
function visible(target){return !!target.getClientRects?.().length&&!document.hidden;}
async function startRig(handle){
 if(handle.disposed||handle.rig||handle.loading||handle.failed||handle.mode==="still"||!permitted()||!visible(handle.target))return handle.loading;
 handle.loading=(async()=>{
  try{
   if(!modulePromise)modulePromise=import(moduleURL).catch(error=>{modulePromise=null;throw error});
   const module=await modulePromise;
   if(handle.disposed||!permitted())return;
   const rig=await module.mountRoyceScene(handle.target,{mini:handle.mode==="mini",modelURL});
   if(handle.disposed||!permitted()){rig.destroy();return;}
   handle.rig=rig;handle.image.remove();handle.target.dataset.visualStatus="real-3d";
   rig.setState(handle.state,handle.audioEnergy);
  }catch{handle.failed=true;if(!handle.disposed)handle.target.dataset.visualStatus="static-portrait";}
  finally{handle.loading=null;}
 })();
 return handle.loading;
}
function mount(target){
 if(!target||!target.appendChild)return null;
 if(mounts.has(target))return mounts.get(target);
 const image=new Image();image.className="royes-approved-portrait";image.alt="";image.setAttribute("aria-hidden","true");
 const handle={target,image,state:"idle",audioEnergy:0,disposed:false,ready:false,mode:mode(target),rig:null,loading:null,failed:false,observer:null};
 mounts.set(target,handle);active.add(handle);
 image.onload=()=>{if(handle.disposed)return;handle.ready=true;if(!handle.rig){target.replaceChildren(image);target.classList.add("royes-visual-host");target.dataset.visualStatus="static-portrait";}};
 image.onerror=()=>{if(!handle.disposed&&!handle.rig)target.dataset.visualStatus="fallback";};image.src=source;
 if(handle.mode!=="still"){
   if(typeof IntersectionObserver==="function"){handle.observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))void startRig(handle)});handle.observer.observe(target);}
   void startRig(handle);
 }
 return handle;
}
function render(target,state,mouth,accessories){
 const handle=mounts.get(target)||mount(target);if(!handle||handle.disposed)return;
 handle.state=states.has(state)?state:"idle";handle.audioEnergy=handle.state==="speaking"&&Number.isFinite(mouth)?Math.max(0,Math.min(1,mouth)):0;
 target.dataset.royceVisualState=handle.state;handle.rig?.setState(handle.state,handle.audioEnergy);void startRig(handle);
}
function destroy(target){const handle=mounts.get(target);if(!handle)return;handle.disposed=true;handle.observer?.disconnect();handle.rig?.destroy();if(handle.image.parentNode===target)handle.image.remove();target.classList.remove("royes-visual-host");delete target.dataset.visualStatus;delete target.dataset.royceVisualState;mounts.delete(target);active.delete(handle);}
function setEntitled(value){entitled=value===true;if(!entitled){for(const h of [...active])destroy(h.target);modulePromise?.then(m=>m.clearModelCache?.()).catch(()=>{});}}
async function command(value){
 if(!recognize(value))return null;
 if(!entitled)return {accepted:false,message:"This virtual activity requires verified DIAMOND Premium."};
 const handles=[...active].filter(h=>h.mode!=="still"&&!h.disposed);
 const pending=handles.map(h=>startRig(h)).filter(Boolean);
 if(pending.length)await Promise.race([Promise.allSettled(pending),new Promise(resolve=>window.setTimeout(resolve,6500))]);
 if(!entitled)return {accepted:false,message:"Premium membership is no longer verified."};
 const rigs=handles.filter(h=>h.rig&&visible(h.target)).map(h=>h.rig);
 if(!rigs.length)return {accepted:false,message:"The private 3D avatar is not available on this device yet. The approved portrait is shown instead; no virtual activity was started."};
 const result=rigs[0].command(value);for(const rig of rigs.slice(1))rig.command(value);
 if(!result.accepted)return {accepted:false,message:result.reason||"This virtual activity isn't supported."};
 const labels={noodles:"prepare virtual noodles",carrot:"prepare virtual carrots",eggs:"boil virtual eggs",art:"make a virtual drawing"};
 return {accepted:true,message:result.activity?"I'll "+labels[result.activity]+" here in the ROYCE 3D scene. This is a virtual animation.":"I've stopped the virtual activity."};
}
window.RoyesAvatarVisual=Object.freeze({mount,render,destroy,setEntitled,command});
})();
