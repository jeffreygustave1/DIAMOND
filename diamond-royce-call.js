/* Premium ROYES foreground browser voice call. Browser speech services, not PSTN or background recording. */
(function(root){
"use strict";
const MAX_CALL_MS=5*60*60*1000, VERIFY_INTERVAL_MS=5*60*1000, VERIFY_TIMEOUT_MS=10000, MAX_LISTEN_MS=45000, MAX_REPLY_MS=45000, MAX_SPEAK_MS=90000, MAX_MESSAGE=4000;
function createController({host=root,doc=host.document,Recognition=host.SpeechRecognition||host.webkitSpeechRecognition,synthesis=host.speechSynthesis,Utterance=host.SpeechSynthesisUtterance,isEligible=()=>false,getMemberKey=()=>"",canStart=()=>true,verifySession=null,sendTurn=async()=>{throw Error("ROYES is unavailable.")},stopOtherVoice=()=>{},onState=()=>{},onPlayback=()=>{},schedule=(fn,ms)=>host.setTimeout(fn,ms),clear=id=>host.clearTimeout(id)}={}){
 const supported=typeof Recognition==="function"&&!!synthesis&&typeof synthesis.speak==="function"&&typeof synthesis.cancel==="function"&&typeof Utterance==="function";
 let active=false,session=0,member="",blockedMember="",muted=false,speaker=true,phase="idle",note="",recognition=null,speech=null,request=null,callTimer=null,listenTimer=null,replyTimer=null,speechTimer=null,verifyTimer=null,verifyTimeout=null,verifying=null;
 const entitled=()=>isEligible()===true&&String(getMemberKey()||"")!=="";
 const valid=()=>active&&entitled()&&String(getMemberKey()||"")===member&&!doc?.hidden;
 const state=()=>Object.freeze({supported,active,muted,speaker,phase,note,eligible:entitled(),canStart:canStart()===true&&String(getMemberKey()||"")!==blockedMember});
 const render=()=>onState(state());
 function update(next,message){phase=next;note=message;render()}
 function stopRecognition(){const rec=recognition;recognition=null;if(listenTimer!==null){clear(listenTimer);listenTimer=null}if(rec){rec.onstart=rec.onresult=rec.onerror=rec.onend=null;try{rec.abort()}catch{}}}
 function stopSpeech(){const u=speech;speech=null;try{onPlayback(false)}catch{}if(speechTimer!==null){clear(speechTimer);speechTimer=null}if(u){u.onstart=u.onend=u.onerror=null;try{synthesis.cancel()}catch{}}}
 function stopRequest(){const controller=request;request=null;if(replyTimer!==null){clear(replyTimer);replyTimer=null}if(controller)controller.abort()}
 function stopVerification(){
  if(verifyTimer!==null){clear(verifyTimer);verifyTimer=null}
  if(verifyTimeout!==null){clear(verifyTimeout);verifyTimeout=null}
  const check=verifying;verifying=null;if(check)check.abort();
 }
 function scheduleVerification(){
  if(typeof verifySession!=="function"||!ensure())return;
  verifyTimer=schedule(()=>{verifyTimer=null;void checkSession()},VERIFY_INTERVAL_MS);
 }
 async function checkSession(){
  if(!ensure()||typeof verifySession!=="function"||verifying)return;
  const current=session,check=new AbortController();verifying=check;
  verifyTimeout=schedule(()=>{if(verifying===check)end("Secure call verification timed out. Start a new call to reconnect.")},VERIFY_TIMEOUT_MS);
  try{
   const stillValid=await verifySession({signal:check.signal});
   if(verifying!==check||current!==session||!active)return;
   if(stillValid!==true){blockedMember=member;end("Your verified Premium session ended. Sign in again before calling.");return}
   if(!ensure())return;
   stopVerification();scheduleVerification();
  }catch{if(verifying===check&&current===session)end("The secure connection could not be verified. Start a new call to reconnect.")}
 }
 function end(message="Call ended."){
  const wasActive=active;active=false;session++;member="";muted=false;speaker=true;
  if(callTimer!==null){clear(callTimer);callTimer=null}stopRecognition();stopSpeech();stopRequest();stopVerification();
  update("idle",wasActive?message:note);
 }
 function ensure(){if(valid())return true;if(active)end("Call ended because this page or Premium session changed.");return false}
 function pause(message){if(!ensure())return;stopRecognition();update(muted?"muted":"paused",muted?"Microphone muted.":message)}
 function nextTurn(){if(!ensure())return false;if(muted){update("muted","Microphone muted.");return false}return listen()}
 function listen(){
  if(!ensure()||muted||recognition||request||speech)return false;
  let rec;const current=session,final=new Map();
  try{
   rec=new Recognition();recognition=rec;rec.continuous=false;rec.interimResults=true;rec.lang=host.navigator?.language||"en-US";
   const currentRec=()=>recognition===rec&&current===session&&ensure()&&!muted;
   rec.onstart=()=>{if(currentRec())update("listening","Listening… Speak to ROYES.")};
   rec.onresult=event=>{
    if(!currentRec())return;
    for(let i=event.resultIndex||0;i<event.results.length;i++){const item=event.results[i];if(item?.isFinal)final.set(i,String(item[0]?.transcript||"").trim());}
    if(!final.size)update("listening","Listening…");
   };
   rec.onerror=event=>{
    if(!currentRec())return;
    const denied=["not-allowed","service-not-allowed","audio-capture"].includes(event.error);
    if(denied){end("Microphone permission or access is unavailable. Check browser settings, or use text.");return}
    pause(event.error==="no-speech"?"No speech heard. Tap Continue when ready.":"Microphone stopped. Tap Continue to try again.");
   };
   rec.onend=()=>{
    if(!currentRec())return;
    const text=[...final.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1]).filter(Boolean).join(" ").trim();
    stopRecognition();
    if(!text){pause("No speech heard. Tap Continue when ready.");return}
    if(text.length>MAX_MESSAGE){pause("That spoken turn was too long. Tap Continue and try a shorter message.");return}
    void submit(text);
   };
   update("connecting","Requesting microphone access…");rec.start();
   // Bound each utterance. Timeout discards partial speech rather than sending it.
   if(recognition===rec)listenTimer=schedule(()=>{if(recognition===rec){pause("Listening timed out. Tap Continue when ready.")}},MAX_LISTEN_MS);
   return true;
  }catch{stopRecognition();pause("Microphone could not start. Tap Continue or use text.");return false}
 }
 async function submit(text){
  if(!ensure()||muted||request||speech)return;
  const current=session,controller=new AbortController();request=controller;
  update("thinking","Connected · preparing spoken reply");
  replyTimer=schedule(()=>{if(request===controller&&current===session){end("ROYES did not reply in time. Reopen the conversation to check for a saved response.")}},MAX_REPLY_MS);
  try{
   const answer=await sendTurn(text,{signal:controller.signal});
   if(request!==controller||current!==session||!ensure())return;
   if(replyTimer!==null){clear(replyTimer);replyTimer=null}request=null;
   if(typeof answer!=="string"||!answer.trim()){pause("No spoken reply was returned. Tap Continue or use text.");return}
   if(!speaker){nextTurn();return}
   speak(answer);
  }catch(error){
   if(request!==controller||current!==session||!active)return;
   if(replyTimer!==null){clear(replyTimer);replyTimer=null}request=null;
   if(!ensure())return;
   if(error?.status===401||error?.status===403||error?.status===409){end("Call ended because your secure conversation needs to be reopened.");return}
   pause(error?.status===429?"The voice service has reached its usage limit. Wait before continuing, or read the saved conversation.":"ROYES could not respond. Check the written conversation before continuing.");
  }
 }
 function speak(answer){
  if(!ensure()||!speaker){nextTurn();return}
  try{
   const current=session,u=new Utterance(answer.slice(0,MAX_MESSAGE));speech=u;u.lang=host.navigator?.language||"en-US";const femaleDevice=root.DiamondDeviceVoice?.apply(u,synthesis,u.lang)===true;const speakingNote=femaleDevice?"ROYES is speaking · temporary female device voice":"ROYES is speaking · temporary default device voice (female voice unavailable)";
   const done=()=>{if(speech!==u||current!==session||!ensure())return;stopSpeech();nextTurn()};
   u.onstart=()=>{if(speech===u&&current===session&&ensure()){try{onPlayback(true)}catch{}update("speaking",speakingNote)}};
   u.onend=done;
   u.onerror=()=>{if(speech===u&&current===session&&ensure()){stopSpeech();pause("Spoken playback is unavailable. The answer is in the conversation. Tap Continue.")}};
   update("speaking",speakingNote);synthesis.speak(u);
   if(speech===u)speechTimer=schedule(()=>{if(speech===u){stopSpeech();pause("Spoken playback timed out. Tap Continue or read the answer.")}},MAX_SPEAK_MS);
  }catch{stopSpeech();pause("Spoken playback is unavailable. The answer is in the conversation. Tap Continue.")}
 }
 function start({userGesture=false}={}){
  if(active)return false;
  // Only an explicit trusted Call action may start capture. The browser's
  // microphone permission remains native, and Recognition.start runs in the
  // same click stack (no dialogue, await, background listener or auto-start).
  if(userGesture!==true||host.navigator?.userActivation?.isActive===false){update("idle","Tap Call ROYES to start your foreground call.");return false;}
  if(!entitled()){update("idle","ROYES calls require verified Premium access.");return false}
  if(!supported){update("idle","Voice calls are unavailable in this browser. You can still type to ROYES.");return false}
  if(doc?.hidden){update("idle","Keep this page visible to use a ROYES call.");return false}
  if(canStart()!==true){update("idle","Wait for your private conversation to finish loading.");return false}
  const requestedMember=String(getMemberKey());
  if(blockedMember===requestedMember){update("idle","Your verified Premium session ended. Sign in again before calling.");return false}
  // Recheck entitlement and ownership before opening any microphone activity.
  if(!entitled()||String(getMemberKey())!==requestedMember||doc?.hidden||canStart()!==true)return false;
  try{stopOtherVoice()}catch{update("idle","Other voice activity could not stop. Close it before starting this call.");return false}
  active=true;member=requestedMember;session++;muted=false;speaker=true;
  callTimer=schedule(()=>end("Call ended after five hours. Start a new call when ready."),MAX_CALL_MS);scheduleVerification();
  update("connecting","Starting your ROYES call…");listen();return active;
 }
 function toggleMute(){
  if(!ensure())return false;muted=!muted;
  if(muted){stopRecognition();if(!request&&!speech)update("muted","Microphone muted.");else render()}
  else if(!request&&!speech)listen();else render();return muted;
 }
 function toggleSpeaker(){
  if(!ensure())return false;speaker=!speaker;
  if(!speaker&&speech){stopSpeech();nextTurn()}else render();return speaker;
 }
 function interrupt(){if(!ensure()||!speech)return false;stopSpeech();return nextTurn()}
 function resume(){if(!ensure()||muted||phase!=="paused")return false;return listen()}
 function sync(){if(blockedMember&&String(getMemberKey()||"")!==blockedMember)blockedMember="";if(active&&!valid())end("Call ended because this page or Premium session changed.");else render()}
 function visibility(){if(doc?.hidden&&active)end("Call ended when this page became hidden.")}
 function pageHide(){if(active)end("Call ended when you left the page.")}
 doc?.addEventListener?.("visibilitychange",visibility);host.addEventListener?.("pagehide",pageHide);
 function destroy(){end();doc?.removeEventListener?.("visibilitychange",visibility);host.removeEventListener?.("pagehide",pageHide)}
 return Object.freeze({start,end,toggleMute,toggleSpeaker,interrupt,resume,sync,destroy,state});
}
function mount({dialog,anchor,isEligible,getMemberKey,canStart,verifySession,sendTurn,stopOtherVoice,onActive=()=>{},onPlayback=()=>{},host=root}){
 if(!dialog||typeof sendTurn!=="function")return null;
 const doc=dialog.ownerDocument,form=anchor||dialog.querySelector("#diamondPersonaForm");if(!form)return null;
 const section=doc.createElement("section");section.className="diamond-royce-call";section.hidden=true;section.setAttribute("aria-label","ROYES voice call");
 const toolbar=doc.createElement("div");toolbar.className="diamond-royce-call-toolbar";
 function button(label){const el=doc.createElement("button");el.type="button";el.textContent=label;return el}
 const start=button("☎ Call ROYES"),mic=button("Mute"),speaker=button("Speaker on"),resume=button("Continue"),interrupt=button("Interrupt"),hangup=button("Hang up");
 start.className="diamond-royce-call-start";hangup.className="diamond-royce-call-end";
 mic.setAttribute("aria-label","Mute microphone");speaker.setAttribute("aria-label","Spoken reply playback");speaker.title="Controls spoken replies, not your phone or computer's physical speaker routing.";
 interrupt.title="Stop the current spoken reply and listen for your next turn.";
 for(const b of [start,mic,speaker,resume,interrupt,hangup])toolbar.append(b);
 const disclosure=doc.createElement("p");disclosure.className="diamond-royce-call-disclosure";disclosure.id="diamond-royce-call-disclosure";
 disclosure.textContent="Browser/device speech may process your mic and replies. Recognized turns are sent and saved as private chat text; DIAMOND does not record raw audio. Temporary device voice. Mute stops the mic; Speaker toggles replies. Hang up or leave to end.";
 const privacyDetails=doc.createElement("details");privacyDetails.className="diamond-royce-call-privacy";
 const summary=doc.createElement("summary");summary.textContent="Call privacy and limits";
 const details=doc.createElement("p");details.className="diamond-royce-call-privacy-copy";
 details.textContent="Selecting Call ROYES requests browser microphone access. Each final recognized turn is automatically sent to your private ROYES conversation and saved as account text. Your browser or device speech service may process microphone audio and spoken replies; DIAMOND does not record raw audio. DIAMOND neural voice is not connected, so replies use the temporary device voice. Mute stops microphone capture and discards unsent turns. Speaker controls spoken playback, not physical device output routing. This is a foreground browser call: Hang up, leaving this page, losing visibility, or losing verified Premium access ends it. Calls can remain open for up to five hours, subject to secure account checks, browser availability, and service usage limits.";
 privacyDetails.append(summary,details);start.setAttribute("aria-describedby",disclosure.id);
 const status=doc.createElement("p");status.className="diamond-royce-call-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 section.append(disclosure,privacyDetails,toolbar,status);dialog.insertBefore(section,form);
 const controller=createController({host,doc,isEligible,getMemberKey,canStart,verifySession,sendTurn,stopOtherVoice,onPlayback,onState:s=>{
  section.hidden=!s.eligible;section.dataset.phase=s.phase;
  disclosure.hidden=s.active;privacyDetails.hidden=s.active;
  start.hidden=s.active;start.disabled=!s.supported||!s.canStart;start.title=!s.supported?"This browser does not support two-way speech.":"Start a foreground voice call";
  for(const b of [mic,speaker,hangup])b.hidden=!s.active;
  mic.textContent=s.muted?"Unmute":"Mute";mic.setAttribute("aria-label",s.muted?"Unmute microphone":"Mute microphone");mic.setAttribute("aria-pressed",String(s.muted));
  speaker.textContent=s.speaker?"Speaker on":"Speaker off";speaker.setAttribute("aria-pressed",String(s.speaker));
  resume.hidden=!s.active||s.phase!=="paused"||s.muted;
  interrupt.hidden=!s.active||s.phase!=="speaking";
  status.textContent=!s.supported?"Voice calls are unavailable in this browser. You can still type.":s.note||"Voice call · Temporary device voice";
  onActive(s.active);
 }});
 start.addEventListener("click",event=>{if(event.isTrusted)controller.start({userGesture:true})});mic.addEventListener("click",controller.toggleMute);speaker.addEventListener("click",controller.toggleSpeaker);resume.addEventListener("click",controller.resume);interrupt.addEventListener("click",controller.interrupt);hangup.addEventListener("click",()=>controller.end());
 controller.sync();return controller;
}
root.DiamondRoyceCall=Object.freeze({version:4,createController,mount});
})(globalThis);
