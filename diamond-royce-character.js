/* Current Royce panel: the earlier owner-approved articulated model, not an emoji.
 * Only mount from verified membership state. No persistent browser storage. */
(function(root){
"use strict";
const MODEL="/api/royes/model?character=royce&format=model",PORTRAIT="/api/royes/model?character=royce&format=portrait";
const RUNTIME="/assets/royes/true3d/royce-scene.mjs?v=20261225.3";
function mount({dialog,royceButton,isPremium,getMemberKey,mainHost=null,previewHost=null,onPortrait=()=>{}}){
 if(!dialog||!royceButton)return null;
 const doc=dialog.ownerDocument,sidebar=royceButton.querySelector(".diamond-persona-icon"),heading=dialog.querySelector(".diamond-persona-heading"),head=dialog.querySelector("#diamondPersonaIcon");
 if(!sidebar||!heading||!head)return null;
 const scene=doc.createElement("section");scene.className="diamond-royce-character";scene.hidden=true;scene.setAttribute("aria-label","Original approved ROYES character");
 const canvas=doc.createElement("div");canvas.className="diamond-royce-scene";canvas.setAttribute("aria-hidden","true");
 const status=doc.createElement("p");status.className="diamond-royce-character-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const credit=doc.createElement("p");credit.className="diamond-royce-character-credit";credit.append("Original mesh by ",link("Meshy","https://meshy.ai")," (",link("CC BY 4.0","https://creativecommons.org/licenses/by/4.0/"),"); modified texture and articulated rig.");
 function link(text,href){const a=doc.createElement("a");a.href=href;a.textContent=text;a.target="_blank";a.rel="noopener noreferrer";return a;}
 scene.append(canvas,status,credit);if(mainHost)mainHost.insertBefore(scene,mainHost.querySelector(".diamond-royce-call"));else heading.after(scene);
 sidebar.classList.add("diamond-royce-character-icon");previewHost?.classList.add("diamond-royce-character-icon");
 let miniCanvas=null,lastPreview=0,owner="",generation=0,renderId=0,assetController=null,portraitJob=null,modelJob=null,portraitURL="",modelData=null,runtimePromise=null,rig=null,rigHost=null,rigPending=false,failed3d=false,portraitFailed=false,active=true,scheduled=false,mode="";
 const motion=root.matchMedia?.("(prefers-reduced-motion: reduce)");
 const key=()=>{try{return isPremium()===true?String(getMemberKey()||""):""}catch{return ""}};
 const canMove=()=>!doc.hidden&&!motion?.matches&&!root.navigator?.connection?.saveData;
 const isRoyce=()=>mainHost?!!owner&&visible(mainHost):dialog.open&&dialog.getAttribute("data-assistant")==="royce";
 const visible=el=>{if(!el||!el.getClientRects().length)return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<root.innerWidth&&r.top<root.innerHeight};
 function valid(g){return active&&!!owner&&generation===g&&key()===owner;}
 function stopRig(){if(!rig&&!rigHost&&!rigPending)return;renderId++;const previous=rig;rig=null;rigHost=null;rigPending=false;try{previous?.destroy()}catch{}}
 function placeholder(target,label="R"){
  if(!target||target.dataset.royceVisual===label&&target.firstChild?.textContent===label)return;
  target.replaceChildren();const span=doc.createElement("span");span.className="diamond-royce-neutral";span.textContent=label;target.append(span);target.dataset.royceVisual=label;
 }
 function showPortrait(target){
  if(!portraitURL){placeholder(target);return;}
  if(target.dataset.royceVisual==="portrait"&&target.firstChild?.getAttribute("src")===portraitURL)return;
  const img=doc.createElement("img");img.className="diamond-royce-approved-portrait";img.alt="";img.draggable=false;img.src=portraitURL;
  img.addEventListener("error",()=>{if(img.parentNode===target)placeholder(target)},{once:true});
  target.replaceChildren(img);target.dataset.royceVisual="portrait";
 }
 function wipe(){
  generation++;stopRig();assetController?.abort();assetController=null;portraitJob=null;modelJob=null;modelData=null;failed3d=false;portraitFailed=false;
  if(portraitURL){root.URL.revokeObjectURL(portraitURL);portraitURL="";}onPortrait("");
  runtimePromise?.then(m=>m.clearModelCache?.()).catch(()=>{});
  sidebar.replaceChildren();delete sidebar.dataset.royceVisual;if(previewHost){previewHost.replaceChildren();delete previewHost.dataset.royceVisual;}miniCanvas=null;
  if(head.classList.contains("diamond-royce-character-icon")){if(dialog.getAttribute("data-assistant")==="royce")head.replaceChildren();head.classList.remove("diamond-royce-character-icon");delete head.dataset.royceVisual;}
  canvas.replaceChildren();delete canvas.dataset.royceVisual;status.textContent="";scene.hidden=true;mode="";
 }
 function request(url,type,g){
  if(!valid(g))return Promise.reject(new Error("Entitlement is no longer verified."));
  assetController??=new AbortController();
  return root.fetch(url,{credentials:"same-origin",cache:"no-store",signal:assetController.signal}).then(async res=>{
   if(!res.ok||res.headers.get("content-type")?.split(";")[0]!==type)throw Error("Private character unavailable");
   const bytes=await res.arrayBuffer();if(!valid(g))throw Error("Entitlement changed");return bytes;
  });
 }
 function portrait(g){
  if(!portraitJob)portraitJob=request(PORTRAIT,"image/png",g).then(bytes=>{
   if(new Uint8Array(bytes).slice(0,8).join(",")!=="137,80,78,71,13,10,26,10")throw Error("Invalid portrait");
   if(valid(g)){portraitURL=root.URL.createObjectURL(new Blob([bytes],{type:"image/png"}));onPortrait(portraitURL);queue();}
  }).catch(()=>{if(valid(g)){portraitFailed=true;queue();}});
  return portraitJob;
 }
 function model(g){
  if(!modelJob)modelJob=request(MODEL,"model/gltf-binary",g).then(bytes=>{
   if(bytes.byteLength<12||new DataView(bytes).getUint32(0,true)!==0x46546c67)throw Error("Invalid rig");
   if(valid(g))modelData=bytes;return bytes;
  });
  return modelJob;
 }
 async function animate(target,g,id,mini){
  rigHost=target;rigPending=true;
  let created=null;
  const stillAuthorized=()=>valid(g)&&renderId===id&&rigHost===target&&canMove()&&visible(target);
  // Use a detached child so a late render cannot append to a signed-out account.
  const slot=doc.createElement("span");slot.className="diamond-royce-renderer";target.replaceChildren(slot);
  target.dataset.royceVisual="loading";
  // Keep the actual portrait visible while the existing GLB loads, without faking animation.
  if(portraitURL){const image=doc.createElement("img");image.className="diamond-royce-approved-portrait diamond-royce-loading-portrait";image.alt="";image.src=portraitURL;slot.append(image);}
  try{
   const data=modelData||await model(g);if(!stillAuthorized())return;
   runtimePromise??=import(RUNTIME);const runtime=await runtimePromise;
   if(!stillAuthorized())return;
   created=await runtime.mountRoyceScene(slot,{mini,modelData:data,onFrame:source=>{
    if(!previewHost||target===previewHost||!stillAuthorized()||!visible(previewHost)||performance.now()-lastPreview<140)return;
    lastPreview=performance.now();if(!miniCanvas){miniCanvas=doc.createElement("canvas");miniCanvas.width=96;miniCanvas.height=96;miniCanvas.className="diamond-premium-mini-canvas";previewHost.replaceChildren(miniCanvas);previewHost.dataset.royceVisual="real-3d-mirror";}
    const c=miniCanvas.getContext("2d");if(!c)return;c.clearRect(0,0,96,96);const side=Math.min(source.width,source.height);c.drawImage(source,(source.width-side)/2,(source.height-side)*.15,side,side,0,0,96,96);
   }});
   if(!stillAuthorized()){created.destroy();created=null;return;}
   slot.querySelector(".diamond-royce-loading-portrait")?.remove();rig=created;target.dataset.royceVisual="real-3d";rigPending=false;
   if(isRoyce())status.textContent="Original approved character · articulated 3D";applyCallState();
  }catch{
   try{created?.destroy()}catch{}
   if(stillAuthorized()){
    failed3d=true;rigHost=null;rigPending=false;showPortrait(target);
    if(isRoyce())status.textContent=portraitURL?"Approved portrait · 3D animation unavailable on this device":"Approved character temporarily unavailable.";
   }
  }finally{
   if(valid(g)&&renderId===id&&rigHost===target&&!rig){rigPending=false;rigHost=null;showPortrait(target);}
   // A sidebar transition can invalidate a pending render while its exact model
   // is loading. Reconcile once after that settles, without creating a second
   // renderer or retrying permanent WebGL/model errors.
   if(valid(g)&&!rig&&!rigPending&&!failed3d&&canMove()&&desired()!=="none")queue();
  }
 }
 function applyCallState(){const phase=mainHost?.querySelector(".diamond-royce-call")?.dataset.phase;rig?.setState?.(["listening","thinking","speaking"].includes(phase)?phase:"idle");}
 function desired(){return isRoyce()?"panel":visible(previewHost||sidebar)?"sidebar":"none";}
 function reconcile(){
  scheduled=false;sync(false);if(!owner)return;
  const g=generation,want=desired();if(want!==mode){stopRig();miniCanvas=null;mode=want;}
  if(scene.hidden!==(want!=="panel"))scene.hidden=want!=="panel";
  // A single entitled portrait is reused from memory; the rig is never mounted
  // for guests and never left behind in a dialog belonging to Diamond Support.
  if(want==="none"){stopRig();showPortrait(previewHost||sidebar);return;}
  portrait(g);
  const target=want==="panel"?canvas:(previewHost||sidebar);
  if(want==="panel"){
   if(!mainHost){head.classList.add("diamond-royce-character-icon");showPortrait(head);}showPortrait(sidebar);
   status.textContent=rig?"Original approved character · articulated 3D":failed3d?(portraitURL?"Approved portrait · 3D animation unavailable on this device":"Approved character temporarily unavailable."):!canMove()?(portraitURL?"Approved portrait · motion disabled on this device":portraitFailed?"Approved character temporarily unavailable.":"Loading approved portrait…"):"Loading original approved character…";
  }else if(head.classList.contains("diamond-royce-character-icon")&&dialog.getAttribute("data-assistant")!=="royce"){
   // Support owns its own icon; never clear or replace it.
   head.classList.remove("diamond-royce-character-icon");delete head.dataset.royceVisual;
  }
  if(previewHost&&previewHost!==target&&(!miniCanvas||!canMove())){if(!canMove())miniCanvas=null;showPortrait(previewHost);}
  applyCallState();if(rigHost===target&&(rig||rigPending)&&canMove()&&visible(target))return;
  stopRig();showPortrait(target);
  if(!canMove()||failed3d||!visible(target))return;
  const id=renderId;void animate(target,g,id,want==="sidebar");
 }
 function queue(){if(!active||scheduled)return;scheduled=true;root.requestAnimationFrame(reconcile);}
 function sync(schedule=true){const next=key();if(next!==owner){wipe();owner=next;}if(!owner){if(sidebar.textContent||scene.hidden===false)wipe();return;}if(schedule)queue();}
 const observer=new MutationObserver(queue);observer.observe(dialog,{attributes:true,attributeFilter:["open","data-assistant"]});observer.observe(royceButton,{attributes:true,attributeFilter:["hidden","disabled"]});if(mainHost)observer.observe(mainHost,{attributes:true,subtree:true,attributeFilter:["hidden","data-profile-open","data-phase","data-call-active"]});
 const io=typeof IntersectionObserver==="function"?new IntersectionObserver(queue):null;io?.observe(sidebar);if(previewHost)io?.observe(previewHost);io?.observe(canvas);
 doc.addEventListener("visibilitychange",queue);motion?.addEventListener?.("change",queue);
 function destroy(){active=false;wipe();owner="";observer.disconnect();io?.disconnect();doc.removeEventListener("visibilitychange",queue);motion?.removeEventListener?.("change",queue);scene.remove();sidebar.classList.remove("diamond-royce-character-icon");previewHost?.classList.remove("diamond-royce-character-icon");}
 sync();return Object.freeze({sync,destroy});
}
root.DiamondRoyceCharacter=Object.freeze({mount});
})(globalThis);
