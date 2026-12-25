import {mountRoyePuppet} from "./approved-puppet.mjs?v=grounded-text-reaction-6";
export function mountApprovedWorkspace({legacy,mainHost,previewHost,center,isPremium,getMemberKey,onPortrait,verifyPremium}){
 const doc=mainHost.ownerDocument,stage=doc.createElement("div"),profile=doc.createElement("div");
 stage.className="royes-approved-background";stage.setAttribute("aria-hidden","true");
 // Keep the exact conversation canvas aligned to the visible center box,
 // not its scrolling transcript. Profile/call still reparent the same canvas.
 const conversationHost=center.parentElement;
 const updateBounds=()=>{
  const r=center.getBoundingClientRect(),host=conversationHost.getBoundingClientRect();
  if(!center.clientWidth||!center.clientHeight)return;
  const values={"--royes-stage-x":r.left-host.left+center.clientLeft,"--royes-stage-y":r.top-host.top+center.clientTop,"--royes-stage-width":center.clientWidth,"--royes-stage-height":center.clientHeight};
  for(const [key,value] of Object.entries(values))if(conversationHost.style.getPropertyValue(key)!==value+"px")conversationHost.style.setProperty(key,value+"px");
 };
 const placeBackground=()=>{
  if(stage.parentNode!==conversationHost)conversationHost.insertBefore(stage,center);
  stage.className="royes-approved-background";updateBounds();
 };
 const boundsObserver=new ResizeObserver(updateBounds);
 boundsObserver.observe(center);boundsObserver.observe(conversationHost);
 window.addEventListener("resize",updateBounds,{passive:true});
 const section=doc.createElement("section");section.className="diamond-royce-character royes-approved-panel";section.hidden=true;section.setAttribute("aria-label","Approved ROYES seated character");
 const scene=doc.createElement("div");scene.className="diamond-royce-scene";section.append(scene);
 const status=doc.createElement("p");status.className="diamond-royce-character-status";status.textContent="Original approved character · articulated 2D";section.append(status);
 let owner="",puppet=null,old=legacy,ready=false,disposed=false,textTurn=null;
 // Text conversations are silent. Store only a bounded numeric presentation
 // envelope derived from the actual returned reply, not its text or audio.
 const now=()=>performance.now();
 function cancelTextTurn(){textTurn=null;puppet?.clearTextReaction?.()}
 function beginTextTurn(){
  cancelTextTurn();
  if(disposed||!owner||member()!==owner||doc.hidden||mainHost.dataset.callActive==="true")return null;
  const token=Object.freeze({});textTurn={owner,token,phase:"thinking",start:now(),expires:now()+120000};
  return token;
 }
 function finishTextTurn(token){
  if(token&&textTurn?.token===token&&textTurn.phase==="thinking")cancelTextTurn();
 }
 function replyTextTurn(token,answer){
  if(!token||textTurn?.token!==token||textTurn.phase!=="thinking"||textTurn.owner!==member()||doc.hidden||mainHost.dataset.callActive==="true")return false;
  if(typeof answer!=="string"||!answer.trim()){cancelTextTurn();return false;}
  // Short text-guided expression. Punctuation permits tiny pauses; accents
  // vary with actual returned word lengths, not a synthetic repeating loop.
  const words=answer.slice(0,420).match(/[\p{L}\p{N}]+|[.,!?;:]/gu)||[];
  if(!words.length){cancelTextTurn();return false;}
  const cues=words.slice(0,32).map(w=>/^[.,!?;:]$/.test(w)?0:Math.min(.82,.36+.045*w.length));
  const start=now(),duration=Math.min(6500,Math.max(1100,cues.length*185+450));
  textTurn={...textTurn,phase:"reply",start,expires:start+duration,cues};
  return true;
 }
 function textActivity(){
  if(!textTurn)return null;
  if(textTurn.owner!==member()||doc.hidden||mainHost.dataset.callActive==="true"||now()>=textTurn.expires){cancelTextTurn();return null;}
  if(textTurn.phase==="thinking")return {phase:now()-textTurn.start<320?"listening":"thinking",mouth:0};
  const age=now()-textTurn.start,span=textTurn.expires-textTurn.start,edge=Math.min(1,age/180,(span-age)/220);
  const progress=Math.min(textTurn.cues.length-.001,age/span*textTurn.cues.length),index=Math.floor(progress),fraction=progress-index;
  return {phase:"text-reply",mouth:Math.max(0,edge)*textTurn.cues[index]*Math.pow(Math.sin(Math.PI*fraction),1.25)};
 }
 function visibility(){if(doc.hidden)cancelTextTurn();}
 doc.addEventListener("visibilitychange",visibility);
 const member=()=>isPremium()?String(getMemberKey()||""):"";
 function place(){
  if(!ready||!owner)return;
  if(!section.isConnected)mainHost.insertBefore(section,mainHost.querySelector(".diamond-royce-call"));
  const panel=!mainHost.hidden;section.hidden=!panel;
  if(panel){if(stage.parentNode!==scene)scene.append(stage);stage.className="royes-approved-stage"}else{placeBackground()}
 }
 function clear(){ready=false;stage.remove();section.remove();previewHost.replaceChildren();onPortrait("");}
 function sync(){
  if(disposed)return;const next=member();
  if(next!==owner){cancelTextTurn();owner=next;puppet?.destroy();puppet=null;if(ready)clear();if(next){
   const expected=next;
   placeBackground();
   puppet=mountRoyePuppet(stage,{profileHost:profile,assetPath:"/api/royes/model?character=royes&format=seated",
    getMotionState:()=>mainHost.dataset.callActive==="true"?mainHost.querySelector(".diamond-royce-call")?.dataset.phase||"idle":"idle",
    getTextActivity:textActivity,
    verifyPremium:async()=>member()===expected&&await verifyPremium(expected)&&member()===expected,
    onReady:url=>{if(member()!==expected)return;old?.destroy();old=null;ready=true;section.hidden=mainHost.hidden;
      const img=doc.createElement("img");img.src=url;img.alt="";previewHost.replaceChildren(img);onPortrait(url);place()},
    onRelease:()=>{if(ready){clear();}else stage.remove();}
   });
  }}
  if(mainHost.dataset.callActive==="true"&&textTurn)cancelTextTurn();
  old?.sync();
  // The existing verified fallback panel must participate in the modal layout
  // immediately, while its asynchronous renderer reconciles on the next frame.
  // Keep it hidden for guests and whenever the actual modal/call is closed.
  if(old&&!ready){const fallback=mainHost.querySelector(".diamond-royce-character:not(.royes-approved-panel)");if(fallback)fallback.hidden=!owner||mainHost.hidden;}
  place();
 }
 const observer=new MutationObserver(sync);observer.observe(mainHost,{attributes:true,attributeFilter:["hidden","data-profile-open","data-call-active"]});
 sync();return Object.freeze({sync,beginTextTurn,finishTextTurn,replyTextTurn,cancelTextTurn,snapshot:()=>puppet?.snapshot(),setSpeechActive:value=>puppet?.setSpeechActive(value),setSpeechAudio:audio=>puppet?.setSpeechAudio(audio),destroy(){disposed=true;cancelTextTurn();doc.removeEventListener("visibilitychange",visibility);observer.disconnect();boundsObserver.disconnect();window.removeEventListener("resize",updateBounds);puppet?.destroy();old?.destroy();clear()}});
}
