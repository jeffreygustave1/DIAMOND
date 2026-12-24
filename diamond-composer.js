/* Canonical Diamond composer, hosted by DiamondChat. Hosts mount with local transport and permission callbacks. */
(function(root){
"use strict";
const version=1, instances=new WeakMap();
const modes=Object.freeze({auto:["Auto","Balanced everyday answers"],think:["Think deeper","More careful, step-by-step problem solving"],intelligent:["Intelligent","Prioritize accuracy, context and useful detail"],fast:["Fast","Short, direct answers"],creative:["Creative","Explore imaginative approaches"],precise:["Precise","Exact, direct answers with uncertainty separated"]});
const logo="https://diamondchat.pages.dev/api/brand-logo";
function render(container,{idPrefix="diamondComposer",ids={},allowModes=true,allowVoice=true,allowScreen=true}={}){
 if(instances.has(container))return instances.get(container);
 const id=name=>{const value=ids[name]||idPrefix+"-"+name;if(!/^[A-Za-z][A-Za-z0-9_-]{0,80}$/.test(value))throw Error("Invalid component ID");return value};
 container.setAttribute("data-diamond-composer","");container.classList.add("diamond-composer");
 container.innerHTML='<button class="send diamond-composer-launcher" id="'+id("launcher")+'" type="button" aria-label="Open Diamond options" data-diamond-options="true" data-diamondchat-logo-slot title="Open Diamond options" aria-expanded="false" aria-controls="'+id("menu")+'"><img src="'+logo+'" data-diamond-controls="true" alt="" aria-hidden="true"></button><div class="send-menu diamond-composer-menu" id="'+id("menu")+'" hidden role="group" aria-label="Diamond options">'+
 (allowVoice?'<div class="diamond-voice-controls"><button id="'+id("mic")+'" type="button" aria-label="Voice typing" aria-pressed="false" title="Voice typing"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg><span>Voice typing</span></button><button id="'+id("talk")+'" type="button" aria-pressed="false">Talk to Diamond</button><button id="'+id("stopVoice")+'" type="button" hidden>Stop voice</button><button id="'+id("audioNote")+'" type="button" disabled hidden title="Audio voice notes are not connected">Audio note unavailable</button></div>':'')+
 (allowScreen?'<button type="button" id="'+id("selected")+'"><span class="send-menu-icon">▣</span><span><strong>Share a selected tab</strong><small>Choose any browser tab in the browser picker</small></span></button><button type="button" id="'+id("live")+'"><span class="send-menu-icon">◉</span><span><strong>Allow live</strong><small>Let DIAMOND watch this browser tab while you navigate</small></span></button><button type="button" id="'+id("stopScreen")+'" hidden>Stop screen share / live</button>':'')+
 (allowModes?'<div class="mode-wrap diamond-composer-mode"><button class="mode-button" id="'+id("modeButton")+'" type="button" aria-expanded="false" aria-controls="'+id("modeMenu")+'">Auto</button><div class="mode-menu" id="'+id("modeMenu")+'" hidden>'+Object.entries(modes).map(([key,[label,desc]])=>'<button data-mode="'+key+'" '+(key==="auto"?'':'data-member-mode disabled aria-disabled="true" ')+'type="button"><strong>'+label+'</strong>'+(key==="auto"?'':' <span class="mode-member-badge">Member</span>')+'<small>'+desc+'</small></button>').join("")+'<p id="'+id("modeNote")+'" class="mode-access-note" role="status">Guest chat uses Auto. Sign in for other modes. Premium is coming soon.</p></div></div>':'')+'</div>';
 const names=["launcher","menu","mic","talk","stopVoice","audioNote","selected","live","stopScreen","modeButton","modeMenu","modeNote"],refs=Object.fromEntries(names.map(name=>[name,container.querySelector("#"+id(name))]));
 const record={refs,container,allowModes,allowVoice,allowScreen};instances.set(container,record);return record;
}
function mount({container,draft,idPrefix,ids,allowModes=true,allowVoice=true,allowScreen=true,status,onStatus=()=>{},onSend=()=>{},onScreenShare=()=>{},onStopScreenShare=()=>{},onMode=()=>{},isMember=()=>false,canSend=()=>true,stopWake=()=>{}}){
 const rec=render(container,{idPrefix,ids,allowModes,allowVoice,allowScreen}),refs=rec.refs;if(rec.controller)return rec.controller;
 if(!status){status=container.ownerDocument.createElement("p");status.className="diamond-composer-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");container.after(status)}
 const note=text=>{status.textContent=text;onStatus(text)};
 let mode="auto",screen={active:false,live:false};const member=()=>isMember()===true;
 function closeMode(){if(refs.modeMenu){refs.modeMenu.hidden=true;refs.modeButton.setAttribute("aria-expanded","false")}}
 function close(restore=false){refs.menu.hidden=true;refs.launcher.setAttribute("aria-expanded","false");closeMode();if(restore)refs.launcher.focus()}
 function toggle(){if(!refs.menu.hidden){close(true);return}refs.menu.hidden=false;refs.launcher.setAttribute("aria-expanded","true");refs.menu.querySelector("button:not([disabled]):not([hidden])")?.focus()}
 refs.launcher.addEventListener("click",event=>{event.stopPropagation();toggle()});
 refs.menu.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close(true)}});
 container.ownerDocument.addEventListener("pointerdown",e=>{if(!container.contains(e.target))close();else if(refs.modeMenu&&!e.target.closest(".diamond-composer-mode"))closeMode()});
 function setMode(next){const value=Object.hasOwn(modes,next)&&(next==="auto"||(rec.allowModes&&member()))?next:"auto";mode=value;if(refs.modeButton){refs.modeButton.dataset.selectedMode=mode;refs.modeButton.textContent=modes[mode][0]}onMode(mode);return mode}
 function refreshAccess(){if(!member())setMode("auto");if(!refs.modeMenu)return;for(const item of refs.modeMenu.querySelectorAll("[data-member-mode]")){item.disabled=!member();item.setAttribute("aria-disabled",String(!member()));item.title=member()?"Available for your member account":"Sign in to use this mode"}refs.modeNote.textContent=member()?"Your current member modes remain available. Premium is coming soon.":"Guest chat uses Auto. Sign in for other modes. Premium is coming soon."}
 if(refs.modeButton){refs.modeButton.addEventListener("click",e=>{e.stopPropagation();refs.modeMenu.hidden=!refs.modeMenu.hidden;refs.modeButton.setAttribute("aria-expanded",String(!refs.modeMenu.hidden))});refs.modeMenu.addEventListener("click",e=>{const item=e.target.closest("[data-mode]");if(!item||item.disabled)return;setMode(item.dataset.mode);closeMode();note(modes[mode][0]+" mode is active.")})}
 function setScreenState(value){screen={active:value?.active===true,live:value?.active===true&&value?.live===true};refs.launcher.classList.toggle("sharing",screen.active);refs.launcher.classList.toggle("live",screen.live);const label=screen.active?"Open Diamond options; screen sharing active":"Open Diamond options";refs.launcher.setAttribute("aria-label",label);refs.launcher.title=label;if(refs.stopScreen)refs.stopScreen.hidden=!screen.active;if(refs.live){const title=refs.live.querySelector("strong"),detail=refs.live.querySelector("small");title.textContent=screen.live?"End live":"Allow live";detail.textContent=screen.live?"Stop DIAMOND's live view.":"Let DIAMOND watch this browser tab while you navigate."}}
 if(refs.selected)refs.selected.addEventListener("click",()=>{close(true);screen.active?onStopScreenShare():onScreenShare("selected")});
 if(refs.live)refs.live.addEventListener("click",()=>{close(true);screen.active?onStopScreenShare():onScreenShare("live")});
 if(refs.stopScreen)refs.stopScreen.addEventListener("click",()=>{close(true);if(screen.active)onStopScreenShare()});
 let voice=null;
 if(refs.mic&&root.DiamondVoiceComposer){voice=root.DiamondVoiceComposer.mount({mic:refs.mic,talk:refs.talk,stopVoice:refs.stopVoice,status,draft,canSend,stopWake});voice.setSendCallback(onSend)}
 else if(refs.mic){refs.mic.disabled=refs.talk.disabled=true;note("Voice controls unavailable in this browser. Type your message.")}
 const submit=()=>{if(voice)voice.submitDraft();else if(canSend())onSend()};
 draft.classList.add("diamond-composer-draft");draft.setAttribute("enterkeyhint","send");draft.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();submit()}});
 refreshAccess();setMode("auto");setScreenState({});
 rec.controller={version,refs,voice,get mode(){return mode},setMode,refreshAccess,setScreenState,close,submit,captureReply:()=>voice?.captureReply()??null,speakReply:(text,token)=>voice?.speakReply(text,token)??false,reset:message=>{close();voice?.reset(message);refreshAccess()}};
 return rec.controller;
}
root.DiamondComposer=Object.freeze({version,render,mount});
})(globalThis);
