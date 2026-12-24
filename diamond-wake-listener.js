(function(root){
"use strict";
let installPrompt=null;root.addEventListener?.("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event});root.addEventListener?.("appinstalled",()=>{installPrompt=null});
function installedApp(){return root.navigator?.standalone===true||["standalone","window-controls-overlay"].some(mode=>root.matchMedia?.("(display-mode: "+mode+")").matches)}
function installInstructions(){const nav=root.navigator||{};const ios=/iPhone|iPad|iPod/i.test(nav.userAgent||"")||(/Mac/.test(nav.platform||"")&&nav.maxTouchPoints>1);return ios?"Add DIAMOND as an app: in Safari, tap Share, choose Add to Home Screen, enable Open as Web App if offered, then tap Add. Open it from your Home Screen.":"Add DIAMOND as an app: use your browser’s Install app or Add to Home screen menu if offered, then open DiamondChat from your apps. If unavailable, use a browser that supports installing web apps."}
async function offerInstall(note){note(installInstructions());const prompt=installPrompt;if(!prompt)return;installPrompt=null;try{await prompt.prompt();const choice=await prompt.userChoice;if(choice?.outcome==="accepted")note("DIAMOND app added. Open it from your apps to enable voice listening.")}catch{note(installInstructions())}}
function parseWake(text,armed=false){
 const value=String(text||"").trim();if(!value)return null;
 const prefix=value.match(/^(?:hey\s+|okay\s+|ok\s+)?diamond(?:[\s,.!?;:]+|$)/i);
 if(prefix){const command=value.slice(prefix[0].length).trim();return {wake:true,command};}
 return armed?{wake:false,command:value}:null;
}
function mount({button,status,isMember,onSignIn,onDraft,isInstalled=installedApp,install=offerInstall,onFlash=()=>{},clearFlash=()=>{},doc= root.document,Recognition=root.SpeechRecognition||root.webkitSpeechRecognition,confirm=message=>root.confirm(message),schedule=(fn,ms)=>root.setTimeout(fn,ms),cancel=id=>root.clearTimeout(id)}){
 let active=null,armed=false,timer=null;
 function note(text){status.textContent=text}
 function resetArmed(){armed=false;if(timer!==null){cancel(timer);timer=null}}
 function idle(text="Tap the diamond to listen."){
   resetArmed();button.setAttribute("aria-pressed","false");button.classList.remove("diamond-wake-active");note(text);
 }
 function stop(message="Listening stopped.",keepFlash=false){
   const old=active;active=null;
   if(old){try{old.abort()}catch{}}
   if(!keepFlash)clearFlash();idle(message);
 }
 function sync(){if(!isInstalled()){stop("Add DIAMOND as an app to enable voice listening.");return}if(!isMember()){stop("Sign in to use the voice wake listener.");return}
   if(!active)idle(Recognition?"Tap the diamond to listen.":"Voice recognition is unavailable here. Type your message.");
 }
 button.addEventListener("click",()=>{
   if(active){stop();return}
   if(!isInstalled()){install(note);return}
   if(!isMember()){sync();onSignIn?.();return}
   if(doc.hidden){note("Open this page to listen.");return}
   if(!Recognition){note("Voice recognition is unavailable here. Type your message.");return}
   if(!confirm("Enable DIAMOND wake listening while this page is open? Your browser’s speech recognition service may process microphone audio. DIAMOND only uses a recognized wake command as a draft. Tap the diamond again to stop.")){note("Listening was not enabled.");return}
   let recorder;
   try{
     recorder=new Recognition();active=recorder;recorder.continuous=true;recorder.interimResults=false;recorder.lang=root.navigator?.language||"en-US";
     recorder.onstart=()=>{if(active!==recorder)return;if(!isInstalled()||!isMember()||doc.hidden){stop();return}onFlash();button.setAttribute("aria-pressed","true");button.classList.add("diamond-wake-active");note('Listening for “Diamond”, “Hey Diamond”, or “Okay Diamond”. Tap to stop.')};
     recorder.onresult=event=>{
       if(active!==recorder||!isMember()||!isInstalled()||doc.hidden){stop();return}
       for(let i=event.resultIndex;i<event.results.length;i++){
         const result=event.results[i];if(!result.isFinal)continue;
         const parsed=parseWake(result[0]?.transcript,armed);if(!parsed)continue;
         if(parsed.wake)onFlash();
         if(parsed.command){stop("Voice command added to your draft. Review before sending.",parsed.wake);onDraft(parsed.command);return}
         resetArmed();armed=true;note("I’m listening for your command.");
         timer=schedule(()=>{resetArmed();if(active===recorder)note('Listening for “Diamond”. Tap to stop.')},10000);
       }
     };
     recorder.onerror=event=>{if(active!==recorder)return;const error=event.error;stop(error==="not-allowed"||error==="service-not-allowed"?"Microphone permission was denied. Tap to try again or type.":"Voice listening stopped. Tap to try again or type.")};
     recorder.onend=()=>{if(active===recorder)stop("Listening ended. Tap to listen again.")};
     button.setAttribute("aria-pressed","true");note("Requesting microphone access… Tap to cancel.");recorder.start();
   }catch{stop("Voice recognition could not start. Type your message.")}
 });
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden){if(active)stop("Listening stopped when the page was hidden.");else clearFlash()}});
 root.addEventListener?.("pagehide",()=>{if(active)stop()});
 sync();return {stop,sync,get active(){return !!active}};
}
root.DiamondWakeListener={mount,parseWake,installedApp,installInstructions};
})(globalThis);
