/* Mounted only on verified Premium access. Geometry and call controls do not grant access. */
window.RoyesFloat=(()=>{
  const finiteFraction=v=>typeof v==="number"&&Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
  function bounds(view,box,margin=8){const left=Math.max(0,Number(view.left)||0)+margin,top=Math.max(0,Number(view.top)||0)+margin;return {minX:left,minY:top,maxX:Math.max(left,left+Math.max(0,view.width-box.width-2*margin)),maxY:Math.max(top,top+Math.max(0,view.height-box.height-2*margin))}}
  function pixelPosition(f,b){return {x:b.minX+finiteFraction(f.x)*(b.maxX-b.minX),y:b.minY+finiteFraction(f.y)*(b.maxY-b.minY)}}
  function clampedPosition(x,y,b){return {x:Math.max(b.minX,Math.min(b.maxX,x)),y:Math.max(b.minY,Math.min(b.maxY,y))}}
  function fractionPosition(p,b){return {x:finiteFraction((p.x-b.minX)/(b.maxX-b.minX||1)),y:finiteFraction((p.y-b.minY)/(b.maxY-b.minY||1))}}
  function mount(options){
    const main=document.querySelector(".main");if(!main||typeof options?.isEntitled!=="function"||!options.isEntitled())return null;
    const backdrop=document.createElement("div");backdrop.className="royes-chat-backdrop";backdrop.id="royesChatBackdrop";backdrop.hidden=true;backdrop.setAttribute("aria-hidden","true");main.prepend(backdrop);
    const float=document.createElement("section");float.className="royes-floating";float.hidden=true;float.setAttribute("aria-label","Personal assistant floating controls");
    float.innerHTML=`<div class="royes-floating-bar"><button type="button" data-drag aria-label="Move assistant window. Use arrow keys to reposition.">⠿</button><span data-name>ROYCE</span><button type="button" data-minimize aria-label="Minimize assistant window">−</button></div><button type="button" data-avatar-button aria-label="Open assistant call options" aria-expanded="false"><span data-avatar aria-hidden="true"></span></button><div data-controls hidden class="royes-floating-controls"><button type="button" data-start>Call</button><button type="button" data-speaker>Speaker</button><button type="button" data-mute>Mute</button><button type="button" data-end>Hang up</button><button type="button" data-workspace>Open workspace</button><p data-call-note role="status">Voice setup required.</p></div>`;
    document.body.appendChild(float);const find=x=>float.querySelector("[data-"+x+"]"),grip=find("drag"),avatarButton=find("avatar-button"),controls=find("controls"),mini=find("minimize"),avatar=find("avatar");
    options.mountAvatar(backdrop);options.mountAvatar(avatar);
    let fractions={x:.92,y:.82},minimized=false,drag=null,latest={},destroyed=false;
    const viewport=()=>({width:Math.min(window.innerWidth,window.visualViewport?.width||window.innerWidth),height:Math.min(window.innerHeight,window.visualViewport?.height||window.innerHeight),left:window.visualViewport?.offsetLeft||0,top:window.visualViewport?.offsetTop||0});
    const limits=()=>bounds(viewport(),{width:float.offsetWidth,height:float.offsetHeight});
    function display(p){float.style.left=Math.round(p.x)+"px";float.style.top=Math.round(p.y)+"px"}
    function layout(){if(!float.hidden&&!destroyed)display(pixelPosition(fractions,limits()))}
    function save(){if(!destroyed&&options.isEntitled())void options.save({overlayX:fractions.x,overlayY:fractions.y,overlayMinimized:minimized})}
    function toggleControls(show){controls.hidden=!show;avatarButton.setAttribute("aria-expanded",String(show));layout()}
    grip.addEventListener("pointerdown",e=>{if(e.button!==0||!options.isEntitled())return;const rect=float.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top};try{grip.setPointerCapture(e.pointerId)}catch{}e.preventDefault()});
    grip.addEventListener("pointermove",e=>{if(!drag||e.pointerId!==drag.id)return;const b=limits(),p=clampedPosition(e.clientX-drag.x,e.clientY-drag.y,b);fractions=fractionPosition(p,b);display(p);e.preventDefault()});
    function endDrag(e){if(!drag||e.pointerId!==drag.id)return;drag=null;try{grip.releasePointerCapture(e.pointerId)}catch{}save()}
    grip.addEventListener("pointerup",endDrag);grip.addEventListener("pointercancel",endDrag);
    grip.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;const b=limits(),p=pixelPosition(fractions,b),step=e.shiftKey?40:10;const next=clampedPosition(p.x+(e.key==="ArrowLeft"?-step:e.key==="ArrowRight"?step:0),p.y+(e.key==="ArrowUp"?-step:e.key==="ArrowDown"?step:0),b);fractions=fractionPosition(next,b);display(next);e.preventDefault()});
    grip.addEventListener("keyup",e=>{if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))save()});
    avatarButton.onclick=()=>{if(options.isEntitled())toggleControls(controls.hidden)};
    mini.onclick=()=>{minimized=!minimized;float.dataset.minimized=String(minimized);mini.textContent=minimized?"+":"−";mini.setAttribute("aria-label",minimized?"Expand assistant window":"Minimize assistant window");if(minimized)toggleControls(false);layout();save()};
    for(const key of ["start","speaker","mute","end","workspace"])find(key).onclick=()=>{if(options.isEntitled())options.actions[key]?.()};
    const resize=()=>layout();window.addEventListener("resize",resize,{passive:true});window.visualViewport?.addEventListener("resize",resize,{passive:true});window.visualViewport?.addEventListener("scroll",resize,{passive:true});
    function update(state={}){
      if(destroyed)return;latest={...latest,...state};const entitled=options.isEntitled();backdrop.hidden=!entitled||!latest.active;float.hidden=!entitled||!(latest.active||latest.callActive);
      if(state.profile&&!drag){const p=state.profile;fractions={x:finiteFraction(p.overlayX),y:finiteFraction(p.overlayY)};minimized=!!p.overlayMinimized;float.dataset.minimized=String(minimized);mini.textContent=minimized?"+":"−";mini.setAttribute("aria-label",minimized?"Expand assistant window":"Minimize assistant window")}
      find("name").textContent=latest.name||"ROYCE";avatarButton.setAttribute("aria-label","Open "+(latest.name||"ROYCE")+" call options");
      find("start").disabled=!latest.callReady||!!latest.callActive;find("speaker").disabled=!latest.speakerReady;find("mute").disabled=!latest.muteReady;find("mute").textContent=latest.muted?"Unmute":"Mute";find("end").disabled=!latest.callActive;
      find("call-note").textContent=latest.callStatus||(latest.callActive?"Call in progress.":latest.callReady?"Ready for a call.":"Verified voice provider required.");
      if(float.hidden)toggleControls(false);layout();
    }
    function destroy(){if(destroyed)return;destroyed=true;window.removeEventListener("resize",resize);window.visualViewport?.removeEventListener("resize",resize);window.visualViewport?.removeEventListener("scroll",resize);options.removeAvatar(backdrop);options.removeAvatar(avatar);float.remove();backdrop.remove()}
    return {update,destroy};
  }
  return {mount,bounds,pixelPosition,clampedPosition,fractionPosition};
})();
