(function(root){
"use strict";
const FOLLOW_UP_MS=7000,RECOGNITION_CYCLE_MS=60000,MAX_RAPID_RESTARTS=4;
let installPrompt=null;root.addEventListener?.("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event});root.addEventListener?.("appinstalled",()=>{installPrompt=null});
function installedApp(){return root.navigator?.standalone===true||["standalone","window-controls-overlay"].some(mode=>root.matchMedia?.("(display-mode: "+mode+")").matches)}
function desktopBrowser(nav=root.navigator||{},match=root.matchMedia?.bind(root)){
 if(typeof match!=="function")return false;
 const ua=String(nav.userAgent||""),platform=String(nav.platform||"");
 if(nav.userAgentData?.mobile===true||/Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|Windows Phone/i.test(ua)||Number(nav.maxTouchPoints||0)>1)return false;
 if(!/(Windows NT|Macintosh|X11|CrOS|Linux x86_64)/i.test(ua+" "+platform))return false;
 try{return match("(hover: hover) and (pointer: fine)").matches===true&&!match("(pointer: coarse)").matches}catch{return false}
}
function installInstructions(){const nav=root.navigator||{};const ios=/iPhone|iPad|iPod/i.test(nav.userAgent||"")||(/Mac/.test(nav.platform||"")&&nav.maxTouchPoints>1);return ios?"Add DIAMOND as an app: in Safari, tap Share, choose Add to Home Screen, enable Open as Web App if offered, then tap Add. Open it from your Home Screen.":"Add DIAMOND as an app: use your browser’s Install app or Add to Home screen menu if offered, then open DiamondChat from your apps. If unavailable, use a browser that supports installing web apps."}
async function offerInstall(note){note(installInstructions());const prompt=installPrompt;if(!prompt)return;installPrompt=null;try{await prompt.prompt();const choice=await prompt.userChoice;if(choice?.outcome==="accepted")note("DIAMOND app added. Open it from your apps to enable voice listening.")}catch{note(installInstructions())}}
function normalizedName(value){return String(value||'').trim().replace(/ +/g,' ')}
function validName(value){const name=normalizedName(value);return name.length>=2&&name.length<=24&&/^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/.test(name)&&!/^(?:hey|okay|ok)(?: |$)/i.test(name)?name:''}
function allowedName(value,premium=false){const name=validName(value);if(!name)return "";if(/^diamond$/i.test(name))return "Diamond";return premium===true&&name.toUpperCase()==="ROYES"?name.toUpperCase():""}
function parseWake(text,armed=false,name='Diamond'){
 const value=String(text||"").trim();if(!value)return null;
 const safe=validName(name)||"Diamond";const phrase=safe.split(" ").join("\\s+");const prefix=value.match(new RegExp("^(?:hey\\s+|okay\\s+|ok\\s+)?"+phrase+"(?:[\\s,.!?;:]+|$)","i"));
 if(prefix){const command=value.slice(prefix[0].length).trim();return {wake:true,command};}
 return armed?{wake:false,command:value}:null;
}
function mount({button,status,isMember,onSignIn,onActiveChange=()=>{},onCommand=async()=>{throw Error('Voice assistant unavailable.')},getMemberKey=()=>"",hasVerifiedPremium=()=>false,onPicker=()=>{},onPickerVisibility=()=>{},onClosePicker=()=>{},readPreference=async key=>{const digest=await root.crypto.subtle.digest("SHA-256",new TextEncoder().encode(key));const scoped="dc-wake-name:"+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");return {value:root.localStorage.getItem(scoped),save:value=>root.localStorage.setItem(scoped,value)}},isInstalled=installedApp,isDesktop=desktopBrowser,install=offerInstall,onFlash=()=>{},clearFlash=()=>{},doc= root.document,Recognition=root.SpeechRecognition||root.webkitSpeechRecognition,synthesis=root.speechSynthesis,Utterance=root.SpeechSynthesisUtterance,confirm=message=>root.confirm(message),schedule=(fn,ms)=>root.setTimeout(fn,ms),cancel=id=>root.clearTimeout(id),now=()=>Date.now()}){
 let enabled=false,active=null,turn=null,utterance=null,deadline=null,retryTimer=null,recognitionTimer=null,rapidRestarts=0,initialPending=false,armed=false,timer=null,alias="Diamond",memberKey="",preference=null,preferenceEpoch=0,selectionVersion=0,premiumVerified=false,hold=null,holdStart=null,suppressClick=false;
 function environmentAllowed(){return isInstalled()||isDesktop()}
 function premiumAvailable(){return environmentAllowed()&&isMember()&&hasVerifiedPremium()===true}
 function premiumNames(){return premiumAvailable()?["ROYES"]:[]}
 function listeningNote(){return `Listening for “${alias}”, “Hey ${alias}”, or “Okay ${alias}”. Tap to stop.`}
 function currentIdentity(){return isMember()?String(getMemberKey()||""):""}
 function eligible(){return environmentAllowed()&&!!memberKey&&currentIdentity()===memberKey&&!doc.hidden&&!!allowedName(alias,premiumAvailable())}
 function speechAvailable(){return !!synthesis&&typeof synthesis.speak==="function"&&typeof Utterance==="function"}
 function engaged(){return enabled}
 function setAlias(value){if(!premiumAvailable()||currentIdentity()!==memberKey)return "Wake-name choices require verified Premium access.";const selected=allowedName(value,premiumAvailable());if(!selected)return "Choose an available wake name.";stop("Wake name set to "+selected+". Tap the diamond to listen.");alias=selected;selectionVersion++;try{preference?.save(alias)}catch{}return ""}
 function openPicker(){if(!environmentAllowed()){note(installInstructions());return}if(!premiumAvailable())return;if(engaged())stop("Listening stopped. Choose a wake name.");onPicker({current:alias,premium:premiumNames(),save:setAlias})}
 function clearHold(){if(hold!==null){cancel(hold);hold=null}holdStart=null}
 button.addEventListener("pointerdown",event=>{if(event.button!==undefined&&event.button!==0)return;clearHold();suppressClick=false;holdStart={x:event.clientX,y:event.clientY};hold=schedule(()=>{hold=null;suppressClick=true;openPicker()},550)});
 button.addEventListener("pointermove",event=>{if(holdStart&&Math.hypot(event.clientX-holdStart.x,event.clientY-holdStart.y)>12)clearHold()});
 for(const name of ["pointerup","pointercancel","pointerleave"])button.addEventListener(name,clearHold);
 button.addEventListener("contextmenu",event=>{clearHold();if(!premiumAvailable())return;event.preventDefault();if(!suppressClick){suppressClick=true;openPicker()}});
 function note(text){status.textContent=text}
 function resetArmed(){armed=false;if(timer!==null){cancel(timer);timer=null}}
 function followUp(){
   resetArmed();armed=true;note("I’m listening for your next question (7 seconds). Tap to stop.");
   timer=schedule(()=>{resetArmed();if(enabled&&!turn&&!utterance)note(listeningNote())},FOLLOW_UP_MS);
 }
 function clearRecognition(){
   const old=active;active=null;
   if(recognitionTimer!==null){cancel(recognitionTimer);recognitionTimer=null}
   if(old){old.onstart=old.onresult=old.onerror=old.onend=old.onspeechstart=null;try{old.abort()}catch{}}
 }
 function clearDeadline(){if(deadline!==null){cancel(deadline);deadline=null}}
 function idle(text="Tap the diamond to listen."){
   onActiveChange(false);resetArmed();button.setAttribute("aria-pressed","false");button.classList.remove("diamond-wake-active");note(text);
 }
 function stop(message="Listening stopped.",keepFlash=false){
   enabled=false;initialPending=false;rapidRestarts=0;clearRecognition();
   if(retryTimer!==null){cancel(retryTimer);retryTimer=null}
   const pending=turn;turn=null;if(pending)pending.abort();
   if(utterance){utterance.onend=utterance.onerror=null;utterance=null;try{synthesis.cancel()}catch{}}
   clearDeadline();if(!keepFlash)clearFlash();idle(message);
 }
 function retryRecognition(elapsed){
   clearRecognition();
   if(!enabled||!eligible()){stop();return}
   if(elapsed<2000)rapidRestarts++;else rapidRestarts=0;
   if(rapidRestarts>MAX_RAPID_RESTARTS){stop("Voice recognition repeatedly stopped. Tap the diamond to try again or type.");return}
   if(retryTimer!==null)cancel(retryTimer);
   // Quiet or normal browser endings may re-arm; rapid failures back off and
   // stop rather than repeatedly prompting or spinning. Never retry permissions.
   retryTimer=schedule(()=>{retryTimer=null;startRecognition()},Math.min(2000,250*2**rapidRestarts));
 }
 function startRecognition(){
   if(!enabled||!eligible()){stop();return}
   if(active||turn||utterance||retryTimer!==null)return;
   let recorder;const began=now();let followUpSpeech=false;
   try{
     recorder=new Recognition();active=recorder;recorder.continuous=true;recorder.interimResults=false;recorder.lang=root.navigator?.language||"en-US";
     const current=()=>active===recorder&&enabled&&eligible();
     recorder.onstart=()=>{
       if(active!==recorder)return;if(!current()){stop();return}
       if(initialPending){initialPending=false;onFlash();followUp()}else if(!armed)note(listeningNote());
     };
     recorder.onspeechstart=()=>{if(current())followUpSpeech=armed};
     recorder.onresult=event=>{
       if(active!==recorder)return;if(!current()){stop();return}
       for(let i=event.resultIndex||0;i<event.results.length;i++){
         const result=event.results[i];if(!result.isFinal)continue;
         // A follow-up that starts within the seven-second window may finish
         // after the window; speech starting later requires a fresh wake phrase.
         const parsed=parseWake(result[0]?.transcript,armed||followUpSpeech,alias);followUpSpeech=false;rapidRestarts=0;
         if(!parsed)continue;
         if(parsed.wake)onFlash();
         if(parsed.command){void runCommand(parsed.command,recorder);return}
         followUp();
       }
     };
     recorder.onerror=event=>{
       if(active!==recorder)return;if(!current()){stop();return}
       if(event.error==="no-speech"){retryRecognition(now()-began);return}
       stop(["not-allowed","service-not-allowed","audio-capture"].includes(event.error)?"Microphone permission or access was denied. Tap to try again or type.":"Voice listening stopped. Tap to try again or type.");
     };
     recorder.onend=()=>{if(active===recorder)retryRecognition(now()-began)};
     recorder.start();
     if(active===recorder)recognitionTimer=schedule(()=>{if(active===recorder)retryRecognition(RECOGNITION_CYCLE_MS)},RECOGNITION_CYCLE_MS);
   }catch{stop("Voice recognition could not start. Type your message.")}
 }
 function sync(){
   const available=environmentAllowed()&&isMember(),eligible=premiumAvailable();onPickerVisibility(eligible);const key=available?currentIdentity():"";
   if(key!==memberKey||!available||premiumVerified!==eligible){if(engaged())stop();clearHold();onClosePicker();if(key===memberKey&&premiumVerified&&!eligible){try{preference?.save("Diamond")}catch{}}alias="Diamond";preference=null;memberKey=key;premiumVerified=eligible;const epoch=++preferenceEpoch,selection=selectionVersion;if(key&&eligible)Promise.resolve().then(()=>readPreference(key)).then(record=>{if(epoch!==preferenceEpoch||key!==currentIdentity()||!premiumAvailable())return;preference=record;if(selectionVersion!==selection){try{preference?.save(alias)}catch{}return}const saved=String(record?.value||"").toUpperCase()==="ROYCE"?"ROYES":allowedName(record?.value,premiumAvailable());if(saved==="ROYES"&&String(record?.value||"").toUpperCase()==="ROYCE"){try{preference?.save("ROYES")}catch{}}if(saved&&saved!==alias){if(engaged())stop();alias=saved;note("Wake name: "+alias+". Tap the diamond to listen.")}}).catch(()=>{});}
   if(!environmentAllowed()){stop("Add DIAMOND as an app on this device to enable voice listening.");return}
   if(!isMember()){stop("Sign in to use the voice wake listener.");return}
   if(!allowedName(alias,premiumAvailable())){if(engaged())stop();alias="Diamond";onClosePicker();try{preference?.save(alias)}catch{}}
   if(!engaged())idle(Recognition?(eligible?"Wake name: "+alias+". Tap to listen; hold or right-click to choose a name.":"Tap the diamond to listen for Diamond."):"Voice recognition is unavailable here. Type your message.");
 }
 button.addEventListener("click",event=>{
   if(suppressClick){suppressClick=false;event?.preventDefault?.();return}
   if(engaged()){stop();return}
   if(!environmentAllowed()){install(note);return}
   if(!isMember()){sync();onSignIn?.();return}
   if(doc.hidden){note("Open this page to listen.");return}
   if(!Recognition){note("Voice recognition is unavailable here. Type your message.");return}
   if(!speechAvailable()){note("Spoken answers are unavailable here. Type your message.");return}
   if(!eligible()){note("Sign in with a verified account to use Awakening.");return}
   if(!confirm("Enable DIAMOND wake listening while this page is open? Your browser’s speech service may process microphone audio. Questions after the wake phrase, or during the seven-second follow-up window, are sent automatically to DIAMOND Chat. Spoken replies may be audible to others and processed by your device voice service. Listening stays on until you tap the diamond again or leave this visible page. No attachments or account actions are submitted.")){note("Listening was not enabled.");return}
   if(!eligible())return;
   enabled=true;initialPending=true;rapidRestarts=0;onActiveChange(true);button.setAttribute("aria-pressed","true");button.classList.add("diamond-wake-active");
   note("Requesting microphone access… Tap to cancel.");startRecognition();
 });
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden){clearHold();onClosePicker();if(engaged())stop("Listening stopped when the page was hidden.");else clearFlash()}});
 root.addEventListener?.("pagehide",()=>{if(engaged())stop()});
 async function runCommand(command,recorder){
   if(active!==recorder||!enabled||!eligible())return;
   // Stop capturing before dispatch or synthesis; never listen to our own reply.
   clearRecognition();resetArmed();clearDeadline();
   const controller=new AbortController();turn=controller;
   note((premiumAvailable()?"ROYES":"DIAMOND")+" is answering… Tap to stop.");
   deadline=schedule(()=>stop("Voice answer timed out. Try again or type."),45000);
   try{
     const answer=await onCommand(command.slice(0,4000),{signal:controller.signal,isCurrent:()=>enabled&&turn===controller&&eligible()&&!controller.signal.aborted});
     if(!enabled||turn!==controller||!eligible()||controller.signal.aborted)return;
     if(typeof answer!=="string"||!answer.trim())throw Error("No answer returned.");
     clearDeadline();
     const u=new Utterance(answer.slice(0,4000));u.lang=root.navigator?.language||"en-US";const femaleDevice=root.DiamondDeviceVoice?.apply(u,synthesis,u.lang)===true;utterance=u;
     u.onend=()=>{
       if(!enabled||utterance!==u||turn!==controller)return;
       if(!eligible()){stop();return}
       utterance=null;turn=null;clearDeadline();followUp();startRecognition();
     };
     u.onerror=()=>{if(utterance===u)stop("Spoken reply unavailable. Read the answer in chat.")};
     note((premiumAvailable()?"ROYES":"DIAMOND")+(femaleDevice?" is speaking using a temporary female device voice.":" is speaking using the temporary default device voice (female voice unavailable).")+" Tap to stop.");synthesis.speak(u);
     if(utterance===u)deadline=schedule(()=>stop("Spoken reply timed out. Read the answer in chat."),90000);
   }catch{if(turn===controller)stop("Voice answer unavailable. Try again or type.")}
 }

 sync();return {stop,sync,openPicker,get active(){return engaged()}};
}
root.DiamondWakeListener={mount,parseWake,validName,allowedName,installedApp,desktopBrowser,installInstructions};
})(globalThis);
