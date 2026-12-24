(function(root){
"use strict";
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
function allowedName(value,premium=false){const name=validName(value);if(!name)return "";if(/^diamond$/i.test(name))return "Diamond";return premium===true&&["ROYES","ROYCE"].includes(name.toUpperCase())?name.toUpperCase():""}
function parseWake(text,armed=false,name='Diamond'){
 const value=String(text||"").trim();if(!value)return null;
 const safe=validName(name)||"Diamond";const phrase=safe.split(" ").join("\\s+");const prefix=value.match(new RegExp("^(?:hey\\s+|okay\\s+|ok\\s+)?"+phrase+"(?:[\\s,.!?;:]+|$)","i"));
 if(prefix){const command=value.slice(prefix[0].length).trim();return {wake:true,command};}
 return armed?{wake:false,command:value}:null;
}
function mount({button,status,isMember,onSignIn,onDraft,getMemberKey=()=>"",hasVerifiedPremium=()=>false,onPicker=()=>{},onPickerVisibility=()=>{},onClosePicker=()=>{},readPreference=async key=>{const digest=await root.crypto.subtle.digest("SHA-256",new TextEncoder().encode(key));const scoped="dc-wake-name:"+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");return {value:root.localStorage.getItem(scoped),save:value=>root.localStorage.setItem(scoped,value)}},isInstalled=installedApp,isDesktop=desktopBrowser,install=offerInstall,onFlash=()=>{},clearFlash=()=>{},doc= root.document,Recognition=root.SpeechRecognition||root.webkitSpeechRecognition,confirm=message=>root.confirm(message),schedule=(fn,ms)=>root.setTimeout(fn,ms),cancel=id=>root.clearTimeout(id)}){
 let active=null,armed=false,timer=null,alias="Diamond",memberKey="",preference=null,preferenceEpoch=0,selectionVersion=0,premiumVerified=false,hold=null,holdStart=null,suppressClick=false;
 function environmentAllowed(){return isInstalled()||isDesktop()}
 function premiumAvailable(){return environmentAllowed()&&isMember()&&hasVerifiedPremium()===true}
 function premiumNames(){return premiumAvailable()?["ROYES","ROYCE"]:[]}
 function listeningNote(){return `Listening for “${alias}”, “Hey ${alias}”, or “Okay ${alias}”. Tap to stop.`}
 function currentIdentity(){return isMember()?String(getMemberKey()||""):""}
 function setAlias(value){if(!premiumAvailable()||currentIdentity()!==memberKey)return "Wake-name choices require verified Premium access.";const selected=allowedName(value,premiumAvailable());if(!selected)return "Choose an available wake name.";stop("Wake name set to "+selected+". Tap the diamond to listen.");alias=selected;selectionVersion++;try{preference?.save(alias)}catch{}return ""}
 function openPicker(){if(!environmentAllowed()){note(installInstructions());return}if(!premiumAvailable())return;if(active)stop("Listening stopped. Choose a wake name.");onPicker({current:alias,premium:premiumNames(),save:setAlias})}
 function clearHold(){if(hold!==null){cancel(hold);hold=null}holdStart=null}
 button.addEventListener("pointerdown",event=>{if(event.button!==undefined&&event.button!==0)return;clearHold();suppressClick=false;holdStart={x:event.clientX,y:event.clientY};hold=schedule(()=>{hold=null;suppressClick=true;openPicker()},550)});
 button.addEventListener("pointermove",event=>{if(holdStart&&Math.hypot(event.clientX-holdStart.x,event.clientY-holdStart.y)>12)clearHold()});
 for(const name of ["pointerup","pointercancel","pointerleave"])button.addEventListener(name,clearHold);
 button.addEventListener("contextmenu",event=>{clearHold();if(!premiumAvailable())return;event.preventDefault();if(!suppressClick){suppressClick=true;openPicker()}});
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
 function sync(){
   const available=environmentAllowed()&&isMember(),eligible=premiumAvailable();onPickerVisibility(eligible);const key=available?currentIdentity():"";
   if(key!==memberKey||!available||premiumVerified!==eligible){if(active)stop();clearHold();onClosePicker();if(key===memberKey&&premiumVerified&&!eligible){try{preference?.save("Diamond")}catch{}}alias="Diamond";preference=null;memberKey=key;premiumVerified=eligible;const epoch=++preferenceEpoch,selection=selectionVersion;if(key&&eligible)Promise.resolve().then(()=>readPreference(key)).then(record=>{if(epoch!==preferenceEpoch||key!==currentIdentity()||!premiumAvailable())return;preference=record;if(selectionVersion!==selection){try{preference?.save(alias)}catch{}return}const saved=allowedName(record?.value,premiumAvailable());if(saved&&saved!==alias){if(active)stop();alias=saved;note("Wake name: "+alias+". Tap the diamond to listen.")}}).catch(()=>{});}
   if(!environmentAllowed()){stop("Add DIAMOND as an app on this device to enable voice listening.");return}
   if(!isMember()){stop("Sign in to use the voice wake listener.");return}
   if(!allowedName(alias,premiumAvailable())){if(active)stop();alias="Diamond";onClosePicker();try{preference?.save(alias)}catch{}}
   if(!active)idle(Recognition?(eligible?"Wake name: "+alias+". Tap to listen; hold or right-click to choose a name.":"Tap the diamond to listen for Diamond."):"Voice recognition is unavailable here. Type your message.");
 }
 button.addEventListener("click",event=>{
   if(suppressClick){suppressClick=false;event?.preventDefault?.();return}
   if(active){stop();return}
   if(!environmentAllowed()){install(note);return}
   if(!isMember()){sync();onSignIn?.();return}
   if(doc.hidden){note("Open this page to listen.");return}
   if(!Recognition){note("Voice recognition is unavailable here. Type your message.");return}
   if(!confirm("Enable DIAMOND wake listening while this page is open? Your browser’s speech recognition service may process microphone audio. DIAMOND only uses a recognized wake command as a draft. Tap the diamond again to stop.")){note("Listening was not enabled.");return}
   let recorder;
   try{
     recorder=new Recognition();active=recorder;recorder.continuous=true;recorder.interimResults=false;recorder.lang=root.navigator?.language||"en-US";
     recorder.onstart=()=>{if(active!==recorder)return;if(!environmentAllowed()||!isMember()||doc.hidden||currentIdentity()!==memberKey||!allowedName(alias,premiumAvailable())){stop();return}onFlash();button.setAttribute("aria-pressed","true");button.classList.add("diamond-wake-active");note(listeningNote())};
     recorder.onresult=event=>{
       if(active!==recorder||!isMember()||!environmentAllowed()||doc.hidden||currentIdentity()!==memberKey||!allowedName(alias,premiumAvailable())){stop();return}
       for(let i=event.resultIndex;i<event.results.length;i++){
         const result=event.results[i];if(!result.isFinal)continue;
         const parsed=parseWake(result[0]?.transcript,armed,alias);if(!parsed)continue;
         if(parsed.wake)onFlash();
         if(parsed.command){stop("Voice command added to your draft. Review before sending.",parsed.wake);onDraft(parsed.command);return}
         resetArmed();armed=true;note("I’m listening for your command.");
         timer=schedule(()=>{resetArmed();if(active===recorder)note(listeningNote())},10000);
       }
     };
     recorder.onerror=event=>{if(active!==recorder)return;const error=event.error;stop(error==="not-allowed"||error==="service-not-allowed"?"Microphone permission was denied. Tap to try again or type.":"Voice listening stopped. Tap to try again or type.")};
     recorder.onend=()=>{if(active===recorder)stop("Listening ended. Tap to listen again.")};
     button.setAttribute("aria-pressed","true");note("Requesting microphone access… Tap to cancel.");recorder.start();
   }catch{stop("Voice recognition could not start. Type your message.")}
 });
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden){clearHold();onClosePicker();if(active)stop("Listening stopped when the page was hidden.");else clearFlash()}});
 root.addEventListener?.("pagehide",()=>{if(active)stop()});
 sync();return {stop,sync,openPicker,get active(){return !!active}};
}
root.DiamondWakeListener={mount,parseWake,validName,allowedName,installedApp,desktopBrowser,installInstructions};
})(globalThis);
