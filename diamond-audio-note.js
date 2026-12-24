/* Optional member voice-note pilot. No audio is captured or uploaded by default. */
(function(){
"use strict";
function install(){
const $=id=>document.getElementById(id),button=$("diamondAudioNote"),status=$("diamondVoiceStatus"),prompt=$("prompt");
if(!button||!status||!prompt)return;
const support=!!(navigator.mediaDevices?.getUserMedia&&window.MediaRecorder&&window.AudioContext&&window.OfflineAudioContext);
let stream=null,rec=null,timer=null,blob=null,uri=null,epoch=0,upload=null,panel=null,ready=false;
const note=t=>status.textContent=t;
function reset(){
 epoch++;if(timer!==null)clearTimeout(timer);timer=null;if(rec){rec.onstop=null;try{if(rec.state!=="inactive")rec.stop()}catch{}rec=null}
 if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}if(upload){upload.abort();upload=null}
 if(uri){URL.revokeObjectURL(uri);uri=null}blob=null;if(panel){panel.remove();panel=null}
 button.textContent=ready?"Record voice note":"Audio note unavailable";button.setAttribute("aria-pressed","false");button.disabled=!ready;button.hidden=!ready;button.hidden=!ready;
}
async function refresh(member=false){ready=false;reset();if(!member||!support)return;const id=epoch;try{const res=await fetch("/api/audio-note",{credentials:"same-origin",cache:"no-store"}),data=await res.json();if(id!==epoch)return;ready=res.ok&&data.available===true;button.disabled=!ready;button.hidden=!ready;button.textContent=ready?"Record voice note":"Audio note unavailable";button.title=ready?"Record and review a short voice note before transcription":"Voice notes unavailable; use voice typing";}catch{}}
function preview(){
 if(!blob?.size){reset();note("No voice note was captured.");return}
 panel=document.createElement("div");panel.setAttribute("role","group");panel.setAttribute("aria-label","Review voice note");
 const label=document.createElement("p");label.textContent="Review your recording. Transcribe sends audio to Cloudflare Workers AI. Only text will be added to your draft.";
 const audio=document.createElement("audio");uri=URL.createObjectURL(blob);audio.src=uri;audio.controls=true;
 const transcribe=document.createElement("button"),discard=document.createElement("button");transcribe.type=discard.type="button";transcribe.textContent="Transcribe note";discard.textContent="Discard";discard.onclick=()=>{reset();note("Recording discarded.")};
 transcribe.onclick=async()=>{
  const id=epoch;transcribe.disabled=true;button.disabled=true;note("Preparing recording…");
  let ac;
  try{
   ac=new AudioContext();const decoded=await ac.decodeAudioData(await blob.arrayBuffer());if(id!==epoch)return;
   if(decoded.duration<1||decoded.duration>30.1)throw Error("Use a recording from 1 to 30 seconds.");
   const size=Math.min(480000,Math.floor(decoded.duration*16000)),mix=new OfflineAudioContext(1,size,16000),src=mix.createBufferSource();src.buffer=decoded;src.connect(mix.destination);src.start();const pcm=(await mix.startRendering()).getChannelData(0);
   if(id!==epoch)return;const wav=new ArrayBuffer(44+pcm.length*2),d=new DataView(wav);
   const tag=(p,s)=>[...s].forEach((c,i)=>d.setUint8(p+i,c.charCodeAt(0)));
   tag(0,"RIFF");d.setUint32(4,wav.byteLength-8,true);tag(8,"WAVE");tag(12,"fmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,16000,true);d.setUint32(28,32000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);tag(36,"data");d.setUint32(40,pcm.length*2,true);for(let i=0;i<pcm.length;i++)d.setInt16(44+i*2,Math.max(-32768,Math.min(32767,Math.round(pcm[i]*32767))),true);
   upload=new AbortController();note("Transcribing note…");
   const r=await fetch("/api/audio-note",{method:"POST",body:wav,headers:{"content-type":"audio/wav","x-diamond-audio-consent":"reviewed"},credentials:"same-origin",signal:upload.signal}),result=await r.json();
   if(id!==epoch)return;if(!r.ok||typeof result.transcript!=="string")throw Error(result.error||"Transcription unavailable.");
   reset();prompt.value=(prompt.value.trim()?prompt.value.trim()+" ":"")+result.transcript;prompt.dispatchEvent(new Event("input",{bubbles:true}));prompt.focus();note("Transcript added. Review it and tap Send.");
  }catch(e){if(id!==epoch)return;note(e?.message||"Could not transcribe this recording.");transcribe.disabled=false;button.disabled=false;}finally{if(ac)try{await ac.close()}catch{}}
 };
 panel.append(label,audio,transcribe,discard);button.closest(".diamond-voice-controls")?.after(panel);if(!panel.isConnected)button.parentElement.after(panel);
 button.textContent="New voice note";note("Recording ready. Review or discard it.");
}
button.onclick=async()=>{
 if(rec?.state==="recording"){rec.stop();return}
 if(!ready)return;if(!confirm("Record up to 30 seconds locally? The recording stays in this tab until you explicitly choose Transcribe note. Cloudflare Workers AI then processes the audio; DiamondChat sends no raw audio to your conversation."))return;
 reset();const id=epoch;window.diamondWakeWorkspace?.stop("Wake stopped before recording.");window.diamondVoiceWorkspace?.reset("Dictation stopped before recording.");button.disabled=true;
 try{const s=await navigator.mediaDevices.getUserMedia({audio:true,video:false});if(id!==epoch||document.hidden){s.getTracks().forEach(t=>t.stop());return}stream=s;let chunks=[];const r=new MediaRecorder(s);rec=r;
 r.ondataavailable=e=>{if(id===epoch&&e.data.size)chunks.push(e.data)};r.onerror=()=>{if(id===epoch){reset();note("Recording could not continue.")}};r.onstop=()=>{if(id!==epoch)return;if(timer!==null)clearTimeout(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=null;rec=null;blob=new Blob(chunks,{type:r.mimeType});chunks=[];button.disabled=false;button.setAttribute("aria-pressed","false");preview()};
 r.start();button.disabled=false;button.textContent="Stop recording";button.setAttribute("aria-pressed","true");note("Recording locally… tap Stop recording.");timer=setTimeout(()=>{if(id===epoch&&r.state==="recording")r.stop()},29500);
 }catch{if(id===epoch){reset();note("Microphone access denied or recording unsupported.")}}
};
document.addEventListener("visibilitychange",()=>{if(document.hidden)reset()});window.addEventListener("pagehide",reset);window.DiamondAudioNote=Object.freeze({refresh,reset});
for(const id of ["diamondMic","diamondTalk","diamondWakeButton"])$(id)?.addEventListener("click",reset,true);
refresh(typeof authenticated!=="undefined"&&authenticated===true&&watchdogMemberVerified===true);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",install,{once:true});else install();
})();