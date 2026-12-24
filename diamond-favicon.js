/* DIAMOND animated browser-tab icons. Native GIF favicons are a static
   fallback in Chromium. Cycle a few pre-rendered local PNG frames only while
   the document is visible. No external decoders, per-frame fetches, canvas,
   hidden-tab timers or changes to home-screen/PWA icons. */
(()=>{"use strict";
 if(window.__diamondFaviconRuntime)return;
 window.__diamondFaviconRuntime=true;
 const script=document.currentScript;
 const manifest=script?.getAttribute("data-diamond-favicon");
 if(!manifest)return;
 let local;
 try{local=new URL(manifest,location.href);if(local.origin!==location.origin)return;}catch{return;}
 const links=[...document.querySelectorAll('link[rel~="icon"]')].filter(link=>link.rel.toLowerCase()==="icon"||link.rel.toLowerCase()==="shortcut icon");
 if(!links.length)return;
 const fallback=links.map(link=>({link,href:link.getAttribute("href"),type:link.getAttribute("type")}));
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 let frames=[],index=0,timer=null,loaded=false,loading=false;
 function applyFrame(f){for(const link of links){link.type="image/png";link.href=f.src;}}
 function stop(restore=false){if(timer!==null){clearTimeout(timer);timer=null;}if(restore){if(frames.length){applyFrame(frames[0]);return;}for(const {link,href,type} of fallback){if(href)link.setAttribute("href",href);if(type)link.setAttribute("type",type);else link.removeAttribute("type");}}}
 function active(){return !document.hidden&&!motion.matches;}
 function tick(){timer=null;if(!active()||!frames.length)return;const f=frames[index];applyFrame(f);index=(index+1)%frames.length;timer=setTimeout(tick,f.delay);}
 async function enable(){if(document.hidden)return;if(loaded){if(motion.matches){stop(true);return;}if(timer===null)tick();return;}if(loading)return;loading=true;
   try{const response=await fetch(local.href,{credentials:"same-origin",cache:"force-cache"});if(!response.ok)return;const body=await response.json();
     if(!Array.isArray(body)||body.length<2||body.length>24||!body.every(f=>typeof f?.src==="string"&&f.src.startsWith("data:image/png;base64,")&&f.src.length<=16000&&Number.isFinite(f.delay)&&f.delay>=150&&f.delay<=1000))return;
     frames=body;loaded=true;if(active())tick();else if(motion.matches)stop(true);
   }catch{}finally{loading=false;}
 }
 function sync(){if(document.hidden)stop();else void enable();}
 document.addEventListener("visibilitychange",sync);
 if(motion.addEventListener)motion.addEventListener("change",sync);else motion.addListener?.(sync);
 window.addEventListener("pagehide",()=>stop());
 window.addEventListener("pageshow",sync);
 void enable();
})();