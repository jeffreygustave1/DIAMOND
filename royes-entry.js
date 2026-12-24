/* Public preview entry only. The full ROYES assistant remains in the isolated Premium preview. */
(() => {
  "use strict";
  function mount(){
    const library=document.getElementById("library");
    if(!library?.parentElement||document.getElementById("royesOpen"))return;
    const entry=document.createElement("button");
    entry.id="royesOpen";entry.type="button";entry.className="royes-entry";
    entry.setAttribute("aria-label","Open ROYES preview information");
    entry.innerHTML='<span id="royesEntryIcon" class="royes-entry-icon" aria-hidden="true">R</span><span>ROYES</span><span class="royes-entry-badge">Preview</span>';
    // Stable placement: immediately below Library and above Diamond Watchdog.
    library.parentElement.insertBefore(entry,library.nextSibling);
    const panel=document.createElement("aside");
    panel.id="royesEntryPreview";panel.className="royes-entry-preview";panel.hidden=true;
    panel.setAttribute("role","dialog");panel.setAttribute("aria-labelledby","royesEntryTitle");
    panel.innerHTML='<button type="button" id="royesEntryClose" class="royes-entry-close" aria-label="Close ROYES preview">×</button><span class="royes-entry-kicker">DIAMOND PREMIUM · PREVIEW</span><h2 id="royesEntryTitle">ROYES</h2><p>Pronounced Royce · your personal AI assistant.</p><div id="royesEntryPortrait" class="royes-entry-portrait" role="img" aria-label="ROYES animated avatar">R</div><p>ROYES is in development. Live calls, Premium subscriptions, personalized profiles and background coding are not available in this public workspace yet.</p><a href="https://diamondchat-royes-premium-st.diamondchat.pages.dev/" target="_blank" rel="noopener noreferrer" class="royes-entry-link">Open the staged preview</a>';
    document.body.appendChild(panel);
    let portraitMounted=false;
    function animate(target){
      if(!target||!window.RoyesAvatarVisual)return;
      window.RoyesAvatarVisual.mount(target);
      window.RoyesAvatarVisual.render(target,"idle",0,{hat:"none",glasses:"aviator",earrings:"stud"});
    }
    animate(document.getElementById("royesEntryIcon"));
    function close(){panel.hidden=true;entry.setAttribute("aria-expanded","false");entry.focus()}
    entry.setAttribute("aria-expanded","false");entry.setAttribute("aria-controls",panel.id);
    entry.onclick=()=>{if(!panel.hidden){close();return}panel.hidden=false;entry.setAttribute("aria-expanded","true");if(!portraitMounted){animate(document.getElementById("royesEntryPortrait"));portraitMounted=true;}document.getElementById("royesEntryClose").focus()};
    document.getElementById("royesEntryClose").onclick=close;
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!panel.hidden)close()});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});
  else mount();
})();
