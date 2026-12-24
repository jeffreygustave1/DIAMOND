/* ROYCE exact user-approved portrait fallback.
 * No sprite switching, fake mouth movement, paper rotation or unverified 3D.
 * The real 3D renderer can register later; the fallback stays honest and static. */
(function(){
"use strict";
const base=document.currentScript?.src||window.location.href;
const source=new URL("assets/royes/portrait-default.png",base).href;
const mounts=new WeakMap();const states=new Set(["idle","listening","thinking","speaking","happy","muted"]);
function mount(target){
 if(!target||!target.appendChild)return null;
 if(mounts.has(target))return mounts.get(target);
 const image=new Image();image.className="royes-approved-portrait";image.alt="";image.setAttribute("aria-hidden","true");
 const handle={image,state:"idle",disposed:false,ready:false};mounts.set(target,handle);
 image.onload=()=>{if(handle.disposed)return;handle.ready=true;target.replaceChildren(image);target.classList.add("royes-visual-host");target.dataset.visualStatus="static-portrait";};
 image.onerror=()=>{if(!handle.disposed)target.dataset.visualStatus="fallback";};image.src=source;
 return handle;
}
function render(target,state,mouth,accessories){const handle=mounts.get(target)||mount(target);if(!handle||handle.disposed)return;handle.state=states.has(state)?state:"idle";target.dataset.royceVisualState=handle.state;}
function destroy(target){const handle=mounts.get(target);if(!handle)return;handle.disposed=true;if(handle.image.parentNode===target)handle.image.remove();target.classList.remove("royes-visual-host");delete target.dataset.visualStatus;delete target.dataset.royceVisualState;mounts.delete(target);}
window.RoyesAvatarVisual=Object.freeze({mount,render,destroy});
})();
