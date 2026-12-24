/* Canonical Diamond composer, hosted by DiamondChat. Hosts mount with local transport and permission callbacks. */
(function(root){
"use strict";
const version=1, instances=new WeakMap();
const modes=Object.freeze({auto:["Auto","Balanced everyday answers"],think:["Think deeper","More careful, step-by-step problem solving"],intelligent:["Intelligent","Prioritize accuracy, context and useful detail"],fast:["Fast","Short, direct answers"],creative:["Creative","Explore imaginative approaches"],precise:["Precise","Exact, direct answers with uncertainty separated"]});
const logo="https://diamondchat.pages.dev/api/brand-logo",releaseUrl="https://diamondchat.pages.dev/api/version";let releasePromise=null;function loadRelease(){if(!root.document||typeof root.fetch!=="function")return Promise.resolve(null);if(!releasePromise)releasePromise=root.fetch(releaseUrl,{cache:"no-store",credentials:"omit"}).then(r=>r.ok?r.json():null).catch(()=>null);return releasePromise;}
function approvedLogo(value){
 try{const base=root.location?.href||"https://diamondchat.pages.dev/",url=new URL(String(value||logo),base),origin=new URL(base).origin;
 const known=["https://diamondchat.pages.dev","https://diamond-lounge.pages.dev","https://diamondlounge.pages.dev","https://diamondsite.pages.dev","https://diamondbot.pages.dev","https://diamondcloud.pages.dev","https://diamondofficial.pages.dev","https://diamondlux.pages.dev"];
 if(url.protocol==="https:"&&!url.username&&!url.password&&(url.origin===origin||known.includes(url.origin)))return url.href;
 }catch{}return logo;
}
function buildActions(menu,doc,registered){
 const actionButtons=new Map();
 for(const action of (Array.isArray(registered)?registered:[]).slice(0,12)){
  if(!action||typeof action.id!=="string"||!/^[a-z][a-z0-9_-]{0,31}$/.test(action.id)||actionButtons.has(action.id)||typeof action.label!=="string"||!action.label.trim())continue;
  const button=doc.createElement("button");button.type="button";button.dataset.diamondAction=action.id;
  const title=doc.createElement("span");title.textContent=action.label.trim().slice(0,60);button.append(title);
  if(typeof action.description==="string"&&action.description.trim()){const detail=doc.createElement("small");detail.textContent=action.description.trim().slice(0,120);title.append(detail)}
  actionButtons.set(action.id,{button,disabled:action.disabled===true});menu.append(button);
 }
 return actionButtons;
}
function render(container,{idPrefix="diamondComposer",ids={},allowModes=true,allowVoice=true,allowScreen=true,allowLive=allowScreen,liveContext=false,selectedLabel,selectedDescription,variant="assistant",brandLogo=logo,menuLabel="Open message options",actions=[],hostActions=[]}={}){
 const custom=variant==="host-actions";if(custom)allowModes=allowVoice=allowScreen=allowLive=false;
 if(instances.has(container))return instances.get(container);
 const id=name=>{const value=ids[name]||idPrefix+"-"+name;if(!/^[A-Za-z][A-Za-z0-9_-]{0,80}$/.test(value))throw Error("Invalid component ID");return value};
 container.setAttribute("data-diamond-composer","");container.classList.add("diamond-composer");
 container.innerHTML='<button class="send diamond-composer-launcher" id="'+id("launcher")+'" type="button" aria-label="Open Diamond options" data-diamond-options="true" data-diamondchat-logo-slot title="Open Diamond options" aria-expanded="false" aria-controls="'+id("menu")+'"><img src="'+logo+'" data-diamond-controls="true" alt="" aria-hidden="true"></button><div class="send-menu diamond-composer-menu" id="'+id("menu")+'" hidden role="group" aria-label="Diamond options">'+
 (allowVoice?'<div class="diamond-voice-controls"><button id="'+id("mic")+'" type="button" aria-label="Voice typing" aria-pressed="false" title="Voice typing"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg><span>Voice typing</span></button><button id="'+id("talk")+'" type="button" aria-pressed="false">Talk to Diamond</button><button id="'+id("stopVoice")+'" type="button" hidden>Stop voice</button><button id="'+id("audioNote")+'" type="button" disabled hidden title="Audio voice notes are not connected">Audio note unavailable</button></div>':'')+
 (allowScreen?'<button type="button" id="'+id("selected")+'"><span class="send-menu-icon">▣</span><span><strong>Share a selected tab</strong><small>Choose any browser tab in the browser picker</small></span></button>':'')+
 (allowLive?'<button type="button" id="'+id("live")+'"><span class="send-menu-icon">◉</span><span><strong>Allow Live</strong><small>'+(liveContext?'Current page content only · no screen capture. Context is included only when you ask.':'Choose a browser tab. Diamond analyzes changing screen content until you stop sharing.')+'</small></span></button>':'')+
 ((allowScreen||allowLive)?'<button type="button" id="'+id("stopScreen")+'" hidden>Stop screen share / live</button>':'')+
 (allowModes?'<div class="mode-wrap diamond-composer-mode"><button class="mode-button" id="'+id("modeButton")+'" type="button" aria-expanded="false" aria-controls="'+id("modeMenu")+'">Auto</button><div class="mode-menu" id="'+id("modeMenu")+'" hidden>'+Object.entries(modes).map(([key,[label,desc]])=>'<button data-mode="'+key+'" '+(key==="auto"?'':'data-member-mode disabled aria-disabled="true" ')+'type="button"><strong>'+label+'</strong>'+(key==="auto"?'':' <span class="mode-member-badge">Member</span>')+'<small>'+desc+'</small></button>').join("")+'<p id="'+id("modeNote")+'" class="mode-access-note" role="status">Guest chat uses Auto. Sign in for other modes. Premium is coming soon.</p></div></div>':'')+'</div>';
 const names=["launcher","menu","mic","talk","stopVoice","audioNote","selected","live","stopScreen","modeButton","modeMenu","modeNote"],refs=Object.fromEntries(names.map(name=>[name,container.querySelector("#"+id(name))]));
 if(refs.selected){if(typeof selectedLabel==="string"&&selectedLabel.trim())refs.selected.querySelector("strong").textContent=selectedLabel.trim().slice(0,90);if(typeof selectedDescription==="string"&&selectedDescription.trim())refs.selected.querySelector("small").textContent=selectedDescription.trim().slice(0,260)}
 if(custom){container.dataset.diamondComposerVariant="host-actions";refs.launcher.classList.remove("send");refs.menu.classList.remove("send-menu");refs.launcher.removeAttribute("data-diamondchat-logo-slot");refs.launcher.removeAttribute("data-diamond-options");refs.launcher.setAttribute("data-diamond-product-logo-slot","");refs.launcher.setAttribute("aria-label",String(menuLabel||"Open message options").slice(0,80));refs.launcher.title=refs.launcher.getAttribute("aria-label");refs.menu.setAttribute("aria-label",refs.launcher.title);
 const image=refs.launcher.querySelector("img");image.removeAttribute("data-diamond-controls");image.src=approvedLogo(brandLogo);
 }
 const registered=custom?actions:hostActions;
 const actionButtons=buildActions(refs.menu,container.ownerDocument,registered);
 if(!allowModes&&!allowVoice&&!allowScreen&&!allowLive&&!actionButtons.size){refs.launcher.hidden=true;container.hidden=true}const record={refs,container,allowModes,allowVoice,allowScreen,allowLive,liveContext:liveContext===true,custom,actionButtons};instances.set(container,record);return record;
}
function mount({container,draft,idPrefix,ids,allowModes=true,allowVoice=true,allowScreen=true,allowLive=allowScreen,liveContext=false,selectedLabel,selectedDescription,status,onStatus=()=>{},onSend=()=>{},onScreenShare,onStopScreenShare,onMode=()=>{},isMember=()=>false,canSend=()=>true,stopWake=()=>{},variant="assistant",brandLogo=logo,menuLabel,actions=[],hostActions=[],onAction,isActionAllowed,keyboardSend=true}){
 if(typeof onScreenShare!=="function"||typeof onStopScreenShare!=="function"){allowScreen=false;allowLive=false}const rec=render(container,{idPrefix,ids,allowModes,allowVoice,allowScreen,allowLive,liveContext,selectedLabel,selectedDescription,variant,brandLogo,menuLabel,actions,hostActions}),refs=rec.refs;if(rec.controller)return rec.controller;
 if(!status){status=container.ownerDocument.createElement("p");status.className="diamond-composer-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");container.after(status)}
 const note=text=>{status.textContent=text;onStatus(text)};
 let mode="auto",screen={active:false,live:false};const copy=Object.fromEntries(Object.entries(modes).map(([k,v])=>[k,[...v]]));const member=()=>isMember()===true;
 function closeMode(){if(refs.modeMenu){refs.modeMenu.hidden=true;refs.modeButton.setAttribute("aria-expanded","false")}}
 function close(restore=false){refs.menu.hidden=true;refs.launcher.setAttribute("aria-expanded","false");closeMode();if(restore)refs.launcher.focus()}
 function actionAllowed(id,item){try{return !item.disabled&&typeof onAction==="function"&&(typeof isActionAllowed==="function"?isActionAllowed(id)===true:rec.custom)}catch{return false}}
 function refreshActions(){for(const [id,item] of rec.actionButtons){item.button.disabled=!actionAllowed(id,item);item.button.setAttribute("aria-disabled",String(item.button.disabled))}}
 for(const [id,item] of rec.actionButtons)item.button.addEventListener("click",e=>{if(!actionAllowed(id,item))return;close(true);try{const result=onAction(id,e);if(result&&typeof result.then==="function")result.catch(error=>note(String(error?.message||"This option is unavailable.").slice(0,160)))}catch(error){note(String(error?.message||"This option is unavailable.").slice(0,160))}});
 function toggle(){refreshActions();if(!refs.menu.hidden){close(true);return}refs.menu.hidden=false;refs.launcher.setAttribute("aria-expanded","true");refs.menu.querySelector("button:not([disabled]):not([hidden])")?.focus()}
 refs.launcher.addEventListener("click",event=>{event.stopPropagation();toggle()});
 refs.menu.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close(true)}});
 container.ownerDocument.addEventListener("pointerdown",e=>{const path=e.composedPath?.()||[];if(!path.includes(container)&&!container.contains(e.target))close();else if(refs.modeMenu&&!path.includes(refs.modeButton.parentElement)&&!e.target.closest?.(".diamond-composer-mode"))closeMode()});
 function setMode(next){const value=Object.hasOwn(modes,next)&&(next==="auto"||(rec.allowModes&&member()))?next:"auto";mode=value;if(refs.modeButton){refs.modeButton.dataset.selectedMode=mode;refs.modeButton.textContent=copy[mode][0]}onMode(mode);return mode}
 function refreshAccess(){refreshActions();if(!member())setMode("auto");if(!refs.modeMenu)return;for(const item of refs.modeMenu.querySelectorAll("[data-member-mode]")){item.disabled=!member();item.setAttribute("aria-disabled",String(!member()));item.title=member()?"Available for your member account":"Sign in to use this mode"}refs.modeNote.textContent=member()?"Your current member modes remain available. Premium is coming soon.":"Guest chat uses Auto. Sign in for other modes. Premium is coming soon."}
 if(refs.modeButton){refs.modeButton.addEventListener("click",e=>{e.stopPropagation();refs.modeMenu.hidden=!refs.modeMenu.hidden;refs.modeButton.setAttribute("aria-expanded",String(!refs.modeMenu.hidden))});refs.modeMenu.addEventListener("click",e=>{const item=e.target.closest("[data-mode]");if(!item||item.disabled)return;setMode(item.dataset.mode);closeMode();note(copy[mode][0]+" mode is active.")})}
 function setScreenState(value){if(rec.custom||!rec.allowScreen&&!rec.allowLive)return;screen={active:value?.active===true,live:value?.active===true&&value?.live===true};refs.launcher.classList.toggle("sharing",screen.active);refs.launcher.classList.toggle("live",screen.live);const contextActive=rec.liveContext&&screen.live;const label=screen.active?(contextActive?"Open Diamond options; current page context active":"Open Diamond options; screen sharing active"):"Open Diamond options";refs.launcher.setAttribute("aria-label",label);refs.launcher.title=label;if(refs.stopScreen){refs.stopScreen.hidden=!screen.active;refs.stopScreen.textContent=contextActive?"Stop live context":"Stop screen share / live"}if(refs.live){const title=refs.live.querySelector("strong"),detail=refs.live.querySelector("small");title.textContent=screen.live?"End Live":"Allow Live";detail.textContent=screen.live?(rec.liveContext?"Stop current-page context.":"Stop Diamond’s live view."):(rec.liveContext?"Current page content only · no screen capture. Context is included only when you ask.":"Choose a browser tab. Diamond analyzes changing screen content until you stop sharing.")}}
 if(refs.selected)refs.selected.addEventListener("click",()=>{close(true);screen.active?onStopScreenShare():onScreenShare("selected")});
 if(refs.live)refs.live.addEventListener("click",()=>{close(true);screen.active?onStopScreenShare():onScreenShare("live")});
 if(refs.stopScreen)refs.stopScreen.addEventListener("click",()=>{close(true);if(screen.active)onStopScreenShare()});
 let voice=null;
 if(refs.mic&&root.DiamondVoiceComposer){voice=root.DiamondVoiceComposer.mount({mic:refs.mic,talk:refs.talk,stopVoice:refs.stopVoice,status,draft,canSend,stopWake});voice.setSendCallback(onSend)}
 else if(refs.mic){refs.mic.disabled=refs.talk.disabled=true;note("Voice controls unavailable in this browser. Type your message.")}
 const submit=()=>{if(voice)voice.submitDraft();else if(canSend())onSend()};
 draft.classList.add("diamond-composer-draft");if(keyboardSend){draft.setAttribute("enterkeyhint","send");draft.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();submit()}});}
 refreshAccess();setMode("auto");setScreenState({});
 function updateCopy(){if(!refs.modeMenu)return;loadRelease().then(release=>{if(!Array.isArray(release?.modes)||!refs.modeMenu)return;for(const item of release.modes){if(!Object.hasOwn(copy,item.id)||typeof item.label!=="string"||typeof item.description!=="string")continue;copy[item.id]=[item.label.slice(0,60),item.description.slice(0,160)];const button=refs.modeMenu.querySelector('[data-mode="'+item.id+'"]');if(button){button.querySelector("strong").textContent=copy[item.id][0];button.querySelector("small").textContent=copy[item.id][1]}}refs.modeButton.textContent=copy[mode][0]})}
 updateCopy();container.ownerDocument.addEventListener("visibilitychange",()=>{if(!container.ownerDocument.hidden){releasePromise=null;updateCopy()}});
 rec.controller={version,refs,voice,get mode(){return mode},setMode,refreshAccess,refreshActions,setScreenState,close,submit,captureReply:()=>voice?.captureReply()??null,speakReply:(text,token)=>voice?.speakReply(text,token)??false,reset:message=>{close();voice?.reset(message);refreshAccess()}};
 return rec.controller;
}
const plusInstances=new WeakMap();
function mountPlus({container,idPrefix="diamondPlus",actions=[],onAction,isActionAllowed,status}={}){
 if(!container||!container.ownerDocument)return null;if(plusInstances.has(container))return plusInstances.get(container);
 if(!/^[A-Za-z][A-Za-z0-9_-]{0,60}$/.test(idPrefix))throw Error("Invalid attachment menu ID");
 const doc=container.ownerDocument,launcher=doc.createElement("button"),menu=doc.createElement("div");
 container.setAttribute("data-diamond-composer","");container.setAttribute("data-diamond-composer-plus","");
 launcher.id=idPrefix+"-launcher";launcher.type="button";launcher.className="diamond-composer-plus-launcher";launcher.textContent="＋";launcher.setAttribute("aria-label","Add attachments");launcher.setAttribute("aria-expanded","false");launcher.setAttribute("aria-controls",idPrefix+"-menu");
 menu.id=idPrefix+"-menu";menu.className="diamond-composer-menu diamond-composer-plus-menu";menu.hidden=true;menu.setAttribute("role","group");menu.setAttribute("aria-label","Attachment options");
 container.replaceChildren(launcher,menu);const items=buildActions(menu,doc,actions);
 function allowed(id,item){try{return !item.disabled&&typeof onAction==="function"&&typeof isActionAllowed==="function"&&isActionAllowed(id)===true}catch{return false}}
 function refreshActions(){for(const [id,item] of items){item.button.disabled=!allowed(id,item);item.button.setAttribute("aria-disabled",String(item.button.disabled))}}
 function close(restore=false){menu.hidden=true;launcher.setAttribute("aria-expanded","false");if(restore)launcher.focus()}
 function note(error){if(status)status.textContent=String(error?.message||"This attachment option is unavailable.").slice(0,160)}
 for(const [id,item] of items)item.button.addEventListener("click",event=>{if(!allowed(id,item))return;close(true);try{const result=onAction(id,event);if(result&&typeof result.then==="function")result.catch(note)}catch(error){note(error)}});
 launcher.addEventListener("click",e=>{e.stopPropagation();refreshActions();if(!menu.hidden){close(true);return}menu.hidden=false;launcher.setAttribute("aria-expanded","true");menu.querySelector("button:not([disabled]):not([hidden])")?.focus()});
 menu.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close(true)}});
 doc.addEventListener("pointerdown",e=>{const path=e.composedPath?.()||[];if(!path.includes(container)&&!container.contains(e.target))close()});
 if(!items.size){launcher.hidden=true;container.hidden=true}refreshActions();const result={version,refs:{launcher,menu},refreshActions,close};plusInstances.set(container,result);return result;
}
root.DiamondComposer=Object.freeze({version,render,mount,mountPlus});
})(globalThis);
