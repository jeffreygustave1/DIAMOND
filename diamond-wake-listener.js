(function(root){
"use strict";
function parseWake(text,armed=false){
 const value=String(text||"").trim();if(!value)return null;
 const prefix=value.match(/^(?:hey\s+|okay\s+|ok\s+)?diamond(?:[\s,.!?;:]+|$)/i);
 if(prefix){const command=value.slice(prefix[0].length).trim();return {wake:true,command};}
 return armed?{wake:false,command:value}:null;
}
function mount({button,status,isMember,onSignIn,onDraft,doc= root.document,Recognition=root.SpeechRecognition||root.webkitSpeechRecognition,confirm=message=>root.confirm(message),schedule=(fn,ms)=>root.setTimeout(fn,ms),cancel=id=>root.clearTimeout(id)}){
 let active=null,armed=false,timer=null;
 function note(text){status.textContent=text}
 function resetArmed(){armed=false;if(timer!==null){cancel(timer);timer=null}}
 function idle(text="Tap the diamond to listen."){
   resetArmed();button.setAttribute("aria-pressed","false");button.classList.remove("diamond-wake-active");note(text);
 }
 function stop(message="Listening stopped."){
   const old=active;active=null;
   if(old){try{old.abort()}catch{}}
   idle(message);
 }
 function sync(){if(!isMember()){stop("Sign in to use the voice wake listener.");return}
   if(!active)idle(Recognition?"Tap the diamond to listen.":"Voice recognition is unavailable here. Type your message.");
 }
 button.addEventListener("click",()=>{
   if(active){stop();return}
   if(!isMember()){sync();onSignIn?.();return}
   if(doc.hidden){note("Open this page to listen.");return}
   if(!Recognition){note("Voice recognition is unavailable here. Type your message.");return}
   if(!confirm("Enable DIAMOND wake listening while this page is open? Your browser’s speech recognition service may process microphone audio. DIAMOND only uses a recognized wake command as a draft. Tap the diamond again to stop.")){note("Listening was not enabled.");return}
   let recorder;
   try{
     recorder=new Recognition();active=recorder;recorder.continuous=true;recorder.interimResults=false;recorder.lang=root.navigator?.language||"en-US";
     recorder.onstart=()=>{if(active!==recorder)return;button.setAttribute("aria-pressed","true");button.classList.add("diamond-wake-active");note('Listening for “Diamond”, “Hey Diamond”, or “Okay Diamond”. Tap to stop.')};
     recorder.onresult=event=>{
       if(active!==recorder||!isMember()||doc.hidden){stop();return}
       for(let i=event.resultIndex;i<event.results.length;i++){
         const result=event.results[i];if(!result.isFinal)continue;
         const parsed=parseWake(result[0]?.transcript,armed);if(!parsed)continue;
         if(parsed.command){stop("Voice command added to your draft. Review before sending.");onDraft(parsed.command);return}
         resetArmed();armed=true;note("I’m listening for your command.");
         timer=schedule(()=>{resetArmed();if(active===recorder)note('Listening for “Diamond”. Tap to stop.')},10000);
       }
     };
     recorder.onerror=event=>{if(active!==recorder)return;const error=event.error;stop(error==="not-allowed"||error==="service-not-allowed"?"Microphone permission was denied. Tap to try again or type.":"Voice listening stopped. Tap to try again or type.")};
     recorder.onend=()=>{if(active===recorder)stop("Listening ended. Tap to listen again.")};
     button.setAttribute("aria-pressed","true");note("Requesting microphone access… Tap to cancel.");recorder.start();
   }catch{stop("Voice recognition could not start. Type your message.")}
 });
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden&&active)stop("Listening stopped when the page was hidden.")});
 root.addEventListener?.("pagehide",()=>{if(active)stop()});
 sync();return {stop,sync,get active(){return !!active}};
}
root.DiamondWakeListener={mount,parseWake};
})(globalThis);
