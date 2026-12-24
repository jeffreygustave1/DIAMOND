/* Registered Watchdog embed. Disabled server gate; no diagnostics or reports leave this browser. */
(()=>{
 "use strict";
 const script=document.currentScript,id=script?.dataset.site;
 if(!/^[a-f0-9-]{36}$/.test(id||""))return;
 const CANON="https://diamondchat.pages.dev",api=new URL(CANON+"/api/support-widget");api.searchParams.set("site",id);
 const modes=new Set(["icon","inline","stacked"]),placements=new Set(["top-left","top-right","bottom-left","bottom-right","inline-footer","inline-sidebar","adjacent-search","owner-opener","hidden"]);
 let controller=null,host=null,registered=null,expiresAt=0,timer=null,stamp=0;
 const authorized=()=>expiresAt>Date.now();
 function revoke(){expiresAt=0;if(timer!==null){clearTimeout(timer);timer=null}controller?.syncEligibility()}
 async function verifiedConfig(){
  if(typeof window.diamondSupportGetAssertion!=="function")return null;
  const assertion=await window.diamondSupportGetAssertion(id);if(typeof assertion!=="string"||!assertion)return null;
  const r=await fetch(api,{method:"POST",mode:"cors",credentials:"omit",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"watchdog-config",assertion})});
  if(!r.ok)return null;const data=await r.json();
  if(data.kind!=="watchdog"||!modes.has(data.displayMode)||!placements.has(data.placement)||!Number.isFinite(data.expiresAt)||data.expiresAt<=Date.now()||data.expiresAt-Date.now()>300000)return null;
  return data;
 }
 async function loadCanonical(){if(window.DiamondWatchdog)return true;return new Promise(resolve=>{const node=document.createElement("script");node.src=CANON+"/diamond-watchdog.js";node.onload=()=>resolve(!!window.DiamondWatchdog);node.onerror=()=>resolve(false);document.head.appendChild(node)})}
 function place(cfg){
  const style=host.style;style.position="fixed";style.zIndex="2147483000";style.top=style.bottom=style.left=style.right="auto";
  let target=null;if(["inline-footer","inline-sidebar","adjacent-search","owner-opener"].includes(cfg.placement)&&/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(cfg.mountId||""))target=document.getElementById(cfg.mountId);
  if(target){style.position="relative";style.zIndex="auto";target.appendChild(host)}
  else{const top=cfg.placement.startsWith("top"),left=cfg.placement.endsWith("left");style[top?"top":"bottom"]="max(16px, env(safe-area-inset-"+(top?"top":"bottom")+"))";style[left?"left":"right"]="max(16px, env(safe-area-inset-"+(left?"left":"right")+"))";document.body.appendChild(host)}
  host.hidden=cfg.placement==="hidden";
 }
 async function refresh(){
  const requestStamp=++stamp;revoke();
  try{
   const cfg=await verifiedConfig();if(requestStamp!==stamp||!cfg||!await loadCanonical()||requestStamp!==stamp)return false;
   // A changed owner-locked appearance must be loaded from a fresh page, not locally overridden.
   if(controller&&registered.displayMode!==cfg.displayMode)return false;
   expiresAt=cfg.expiresAt;registered=cfg;timer=setTimeout(revoke,Math.max(0,expiresAt-Date.now()));
   if(!controller){host=document.createElement("div");host.setAttribute("data-diamond-watchdog-installation","");const button=document.createElement("button");button.type="button";button.setAttribute("aria-label","Diamond Watchdog");host.appendChild(button);controller=window.DiamondWatchdog.mount({launchButton:button,isMember:authorized,hideWhenUnavailable:true,displayMode:cfg.displayMode,lockDisplayMode:true});if(!controller){revoke();return false}}
   place(cfg);controller.syncEligibility();return true;
  }catch{revoke();return false}
 }
 window.DiamondWatchdogEmbed=Object.freeze({refresh,stop:()=>{stamp++;revoke()},open:()=>authorized()&&registered?.placement!=="hidden"&&controller?.open()===true});
 window.addEventListener("pagehide",()=>{stamp++;revoke()});
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",refresh,{once:true});else refresh();
})();
