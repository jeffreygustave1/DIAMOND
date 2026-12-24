/* Neutral placeholder only. User-supplied avatar assets can be installed separately after approval. */
window.DiamondRoyesAvatar=(()=>{
  const addedTargets=new Set();let element=null,visual=null,accessories={hat:"none",glasses:"aviator",earrings:"stud"},state="idle",audioContext=null,analyser=null,source=null,frame=0,connected=false,muted=false,thinking=false,reactionTimer=null;
  function mount(target){
    if(!target)return;
    target.classList.add("royes-avatar");
    target.setAttribute("role","img");
    target.setAttribute("aria-label","ROYCE neutral avatar preview");
    visual=window.RoyesAvatarVisual||null;
    target.innerHTML='<div class="royes-avatar-orb"><div class="royes-avatar-face"><span class="royes-avatar-eye"></span><span class="royes-avatar-eye"></span><span class="royes-avatar-mouth"></span></div><span class="royes-avatar-glint"></span></div><span class="royes-avatar-state" aria-hidden="true">Idle</span>';
    element=target;setState("idle");if(visual?.mount){visual.mount(target);visual.render(target,state,0,accessories)}
  }
  function setState(next,mouth=0){
    const changed=state!==next;state=next;if(!element)return;
    if(visual?.render){visual.render(element,next,Math.max(0,Math.min(1,mouth)),accessories);for(const target of addedTargets)visual.render(target,next,Math.max(0,Math.min(1,mouth)),accessories)}
    element.dataset.state=next;element.style.setProperty("--mouth-open",String(Math.max(0,Math.min(1,mouth))));
    const label={idle:"Idle",listening:"Listening",thinking:"Thinking",speaking:"Speaking",happy:"Response ready",muted:"Muted"}[next]||"Idle";
    const fallbackStatus=element.querySelector(".royes-avatar-state");if(fallbackStatus)fallbackStatus.textContent=label;
    if(changed||element.getAttribute("aria-label")==="ROYCE neutral avatar preview")element.setAttribute("aria-label","ROYCE avatar, "+label.toLowerCase());
  }
  function update(){
    const base=thinking?"thinking":connected?(muted?"muted":"listening"):"idle";
    setState(base);
  }
  function prepareAudio(){
    if(!audioContext&&window.AudioContext)try{audioContext=new AudioContext();void audioContext.resume().catch(()=>{})}catch{}
  }
  function attachRemote(stream){
    if(!audioContext||!stream?.getAudioTracks?.().length)return;
    try{
      source?.disconnect();analyser=audioContext.createAnalyser();analyser.fftSize=256;
      source=audioContext.createMediaStreamSource(stream);source.connect(analyser);
      // Analyse actual remote speech energy only; no synthesis, no recording and no second audio playback.
      const samples=new Uint8Array(analyser.fftSize);
      let last=0;
      function animate(timestamp){
        if(!analyser)return;
        if(timestamp-last>=45){
          analyser.getByteTimeDomainData(samples);let energy=0;
          for(const sample of samples){const v=(sample-128)/128;energy+=v*v}
          const rms=Math.sqrt(energy/samples.length);
          if(connected&&rms>.02)setState("speaking",Math.min(1,rms*6));
          else if(state==="speaking"||state!==(thinking?"thinking":connected?(muted?"muted":"listening"):"idle"))update();
          last=timestamp;
        }
        frame=requestAnimationFrame(animate);
      }
      cancelAnimationFrame(frame);frame=requestAnimationFrame(animate);
    }catch{}
  }
  function setConnection(active){connected=!!active;update()}
  function setMute(value){muted=!!value;update()}
  function setThinking(value){if(thinking===!!value)return;thinking=!!value;update()}
  function react(){
    if(connected||thinking)return;
    clearTimeout(reactionTimer);setState("happy");reactionTimer=setTimeout(update,1100);
  }
  function endAudio(){
    connected=false;muted=false;cancelAnimationFrame(frame);frame=0;try{source?.disconnect()}catch{}
    source=null;analyser=null;if(audioContext)void audioContext.close().catch(()=>{});audioContext=null;update();
  }
  return {mount,addTarget(target){if(!target)return;addedTargets.add(target);if(window.RoyesAvatarVisual){window.RoyesAvatarVisual.mount(target);window.RoyesAvatarVisual.render(target,state,0,accessories)}},removeTarget(target){addedTargets.delete(target);window.RoyesAvatarVisual?.destroy(target)},prepareAudio,attachRemote,setConnection,setMute,setThinking,react,endAudio,setAccessories(value){accessories={hat:value.hat||"none",glasses:value.glasses||"aviator",earrings:value.earrings||"stud"};setState(state)}};
})();
