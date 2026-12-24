/* DIAMOND first-party appearance. Import once, set an app-specific origin-local key.
   Dark is the first-visit default; explicit White or Automatic is retained.
   No account data, telemetry or cross-origin storage. Theme CSS consumes
   html[data-theme="dark"|"light"], mode is html[data-appearance]. */
(()=>{
 "use strict";
 if(window.DiamondAppearance)return;
 const key=document.currentScript?.getAttribute("data-diamond-appearance-key");
 if(!key||!/^diamond[a-z0-9-]+-(?:theme|appearance)$/.test(key))return;
 const valid=value=>["dark","light","auto"].includes(value);
 const media=matchMedia("(prefers-color-scheme: dark)");
 let mode="dark";
 try{const stored=localStorage.getItem(key);if(valid(stored))mode=stored;}catch{}
 function apply(){
   const resolved=mode==="auto"?(media.matches?"dark":"light"):mode;
   document.documentElement.dataset.theme=resolved;
   document.documentElement.dataset.appearance=mode;
   document.documentElement.style.colorScheme=resolved;
   window.dispatchEvent(new CustomEvent("diamondappearancechange",{detail:{mode,resolved}}));
 }
 function set(value){if(!valid(value))return false;mode=value;try{localStorage.setItem(key,value);}catch{}apply();return true;}
 window.DiamondAppearance=Object.freeze({get:()=>mode,set});
 if(media.addEventListener)media.addEventListener("change",()=>{if(mode==="auto")apply();});
 else media.addListener?.(()=>{if(mode==="auto")apply();});
 window.addEventListener("storage",e=>{if(e.key===key){mode=valid(e.newValue)?e.newValue:"dark";apply();}});
 apply();
})();