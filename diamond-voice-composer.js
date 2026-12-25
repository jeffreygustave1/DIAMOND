/* DiamondChat foreground voice: browser dictation and explicit turn-based spoken replies. */
(function(root){
"use strict";
function createController({host=root,doc=host.document,Recognition=host.SpeechRecognition||host.webkitSpeechRecognition,synthesis=host.speechSynthesis,Utterance=host.SpeechSynthesisUtterance,consent=message=>host.confirm(message),onDraft=()=>{},onStatus=()=>{},onState=()=>{},stopWake=()=>{},schedule=(fn,ms)=>host.setTimeout(fn,ms),cancel=id=>host.clearTimeout(id)}={}){
 let listening=null,conversation=false,generation=0,utterance=null,deadline=null,final="";const recognitionAvailable=typeof Recognition==="function",speechAvailable=!!synthesis&&typeof synthesis.speak==="function"&&typeof Utterance==="function";
 const state=()=>({recognitionAvailable,speechAvailable,listening:!!listening,conversation,speaking:!!utterance});
 function render(){onState(state())}function note(text){onStatus(text)}
 function stopSpeech(){generation++;if(utterance){utterance=null;try{synthesis.cancel()}catch{}render()}}
 function endRecognition(message,keepDraft=false){const old=listening;listening=null;if(deadline!==null){cancel(deadline);deadline=null}if(old){try{old.abort()}catch{}}const text=final.trim();final="";if(keepDraft&&text)onDraft(text);render();if(message)note(message)}
 function start(){
  if(listening){stop();return false}
  if(!recognitionAvailable){note("Voice typing is unavailable in this browser. You can still type.");return false}
  if(doc?.hidden){note("Keep this page visible to use the microphone.");return false}
  if(!consent("Use your microphone for voice typing? Your browser’s speech recognition service may process audio. Only the recognized text is added to your draft; nothing is automatically sent or stored as raw audio.")){note("Microphone was not enabled.");return false}
  stopWake();stopSpeech();final="";
  try{const rec=new Recognition();listening=rec;rec.continuous=false;rec.interimResults=true;rec.lang=host.navigator?.language||"en-US";
   rec.onstart=()=>{if(listening!==rec)return;if(doc?.hidden){endRecognition("Microphone stopped because the page is hidden.");return}note("Listening… tap the microphone again to stop.");render()};
   rec.onresult=e=>{if(listening!==rec||doc?.hidden)return;let chunks=[];for(let i=e.resultIndex||0;i<e.results.length;i++){const result=e.results[i];if(result.isFinal)chunks.push(String(result[0]?.transcript||"").trim());else note("Listening…")};if(chunks.length)final=(final+" "+chunks.join(" ")).trim().slice(0,24000)};
   rec.onerror=e=>{if(listening!==rec)return;const detail=e.error;endRecognition(detail==="not-allowed"||detail==="service-not-allowed"?"Microphone permission denied. You can still type.":detail==="no-speech"?"No speech recognized. Tap to try again.":"Voice recognition stopped. Tap to try again.")};
   rec.onend=()=>{if(listening!==rec)return;const heard=!!final.trim();endRecognition(heard?"Voice text added. Review your draft and send.":"Listening ended; no text recognized.",true)};
   note("Requesting microphone access…");render();rec.start();deadline=schedule(()=>{if(listening===rec){endRecognition("Voice typing stopped after 45 seconds. Review your draft.",true)}},45000);return true;
  }catch{endRecognition("Microphone could not start. Type your message.");return false}
 }
 function stop(){if(!listening)return;const old=listening;try{old.stop();note("Finishing voice draft…")}catch{endRecognition("Voice typing stopped.",true)}}
 function abort(message="Microphone stopped."){endRecognition(message,false);stopSpeech()}
 function toggleConversation(){
  if(conversation){conversation=false;abort("Spoken replies off.");render();return false}
  if(!recognitionAvailable||!speechAvailable){note("Two-way voice is unavailable in this browser. Use text or available voice typing.");return false}
  if(doc?.hidden){note("Open this page to use voice conversation.");return false}
  if(!consent("Enable turn-based spoken conversation? Tap the microphone, review the recognized text and explicitly send it. Diamond can read replies through your browser or device voice service, which may process text. Audio may be audible to others. This is not a continuous or phone call.")){note("Spoken replies were not enabled.");return false}
  conversation=true;generation++;note("Spoken replies on. Tap the microphone, review your text and send.");render();return true;
 }
 function captureReply(){return conversation&&!doc?.hidden?generation:null}
 function speakReply(text,token){
  if(token===null||token!==generation||!conversation||doc?.hidden||!speechAvailable||listening||typeof text!=="string"||!text.trim())return false;
  if(utterance){try{synthesis.cancel()}catch{}}
  try{const u=new Utterance(text.slice(0,4000));utterance=u;u.lang=host.navigator?.language||"en-US";const femaleDevice=root.DiamondDeviceVoice?.apply(u,synthesis,u.lang)===true;
   u.onstart=()=>{if(utterance===u){note((femaleDevice?"Speaking using the temporary female device voice.":"Speaking using the temporary default device voice (female voice unavailable).")+" Tap Stop voice to stop.");render()}};
   u.onend=()=>{if(utterance===u){utterance=null;note("Ready for your next spoken turn.");render()}};
   u.onerror=()=>{if(utterance===u){utterance=null;note("Spoken reply unavailable. The written answer is still visible.");render()}};
   synthesis.speak(u);render();return true;
  }catch{utterance=null;note("Spoken reply unavailable. The written answer is still visible.");render();return false}
 }
 function reset(message="Voice stopped."){conversation=false;abort(message);render()}
 doc?.addEventListener?.("visibilitychange",()=>{if(doc.hidden)reset("Voice stopped when this page was hidden.")});
 host.addEventListener?.("pagehide",()=>reset("Voice stopped."));
 render();return {start,stop,abort,toggleConversation,captureReply,speakReply,reset,stopSpeech,state};
}
function mount({mic,talk,stopVoice,status,draft,send,stopWake=()=>{},canSend=()=>true,host=root}){
 const vc=createController({host,stopWake,onStatus:text=>{status.textContent=text},onDraft:text=>{draft.value=(draft.value.trim()?draft.value.trim()+" ":"")+text;draft.dispatchEvent(new Event("input",{bubbles:true}));draft.focus()},onState:s=>{
 mic.disabled=!s.recognitionAvailable;mic.setAttribute("aria-pressed",String(s.listening));mic.title=s.recognitionAvailable?(s.listening?"Stop voice typing":"Voice typing"):"Voice typing unsupported in this browser";talk.disabled=!s.recognitionAvailable||!s.speechAvailable;talk.setAttribute("aria-pressed",String(s.conversation));talk.textContent=s.conversation?"Voice on":"Talk to Diamond";stopVoice.hidden=!s.speaking;}}); 
 mic.onclick=()=>vc.state().listening?vc.stop():vc.start();talk.onclick=()=>vc.toggleConversation();stopVoice.onclick=()=>vc.stopSpeech();const submitDraft=()=>{if(vc.state().listening){vc.stop();status.textContent="Finish reviewing your voice draft before sending.";return}if(canSend())sendDraft()};if(send)send.onclick=submitDraft;
 // Host supplies explicit send callback separately; never called by recognition.
 if(!vc.state().recognitionAvailable)status.textContent="Voice typing is unavailable in this browser. Type your message.";else if(!vc.state().speechAvailable)status.textContent="Voice typing is available; spoken replies are unavailable here.";
 let sendDraft=()=>{};return {...vc,submitDraft,setSendCallback:fn=>{sendDraft=typeof fn==="function"?fn:()=>{}}};
}
root.DiamondVoiceComposer=Object.freeze({version:1,createController,mount});
})(globalThis);
