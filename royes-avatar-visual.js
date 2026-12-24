/* ROYES original avatar: expression atlas + independent member accessories.
 * render's mouth value must come from remote voice energy, not a simulated timer.
 * No microphone or audio generation is performed here. */
(function () {
  "use strict";
  const scriptSource = document.currentScript && document.currentScript.src;
  const atlasURL = new URL("assets/royes/face-expressions.png", scriptSource || window.location.href).href;
  const states = new Set(["idle","listening","thinking","speaking","happy","muted"]);
  const options = {
    hat: new Set(["none","cowboy","fedora","cap"]),
    glasses: new Set(["aviator","none","round","square"]),
    earrings: new Set(["stud","none","hoop","gold"])
  };
  const defaults = Object.freeze({hat:"none",glasses:"aviator",earrings:"stud"});
  const instances = new WeakMap();
  let serial = 0;
  const normalize = values => {
    const out = {};
    Object.keys(defaults).forEach(key => {
      const choice = values && values[key];
      out[key] = options[key].has(choice) ? choice : defaults[key];
    });
    return out;
  };
  const reducedMotion = () => typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function accessoriesSvg(id) {
    const leftAviator = "M25.0 36.3 Q26.0 34.3 33.0 34.3 L39.9 34.3 Q47.1 34.4 48.2 37.6 C48.7 41.6 45.8 50.4 40.2 52.4 C35.2 54.3 30.4 52.0 27.1 46.0 Q24.3 41.0 25.0 36.3Z";
    const reflected = "translate(100 0) scale(-1 1)";
    const frame = "url(#"+id+"-silver)";
    const lens = "url(#"+id+"-lens)";
    const gold = "url(#"+id+"-gold)";
    const gem = "url(#"+id+"-gem)";
    return '<svg class="royes-visual-accessories" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">'+
      '<defs>'+
      '<linearGradient id="'+id+'-silver" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".26" stop-color="#a7a8ac"/><stop offset=".50" stop-color="#f5f5f3"/><stop offset=".80" stop-color="#777b85"/><stop offset="1" stop-color="#f4f6f7"/></linearGradient>'+
      '<linearGradient id="'+id+'-lens" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5f3ec" stop-opacity=".08"/><stop offset=".5" stop-color="#c4b9aa" stop-opacity=".02"/><stop offset="1" stop-color="#d8ecf7" stop-opacity=".045"/></linearGradient>'+
      '<radialGradient id="'+id+'-gem"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#fdfdfd"/><stop offset=".72" stop-color="#c2c7cd"/><stop offset="1" stop-color="#777a81"/></radialGradient>'+
      '<linearGradient id="'+id+'-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2a7"/><stop offset=".45" stop-color="#bd842c"/><stop offset=".75" stop-color="#f5ca76"/><stop offset="1" stop-color="#906427"/></linearGradient>'+
      '<linearGradient id="'+id+'-hat" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#ad7741"/><stop offset=".6" stop-color="#74471f"/><stop offset="1" stop-color="#422311"/></linearGradient>'+
      '<linearGradient id="'+id+'-darkhat" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#5d5b5b"/><stop offset="1" stop-color="#171a1d"/></linearGradient></defs>'+
      '<g data-royes-glasses="aviator" stroke="'+frame+'" stroke-width=".72" stroke-linejoin="round" stroke-linecap="round">'+
      '<path d="'+leftAviator+'" fill="'+lens+'"/><path d="'+leftAviator+'" transform="'+reflected+'" fill="'+lens+'"/>'+
      '<path d="M39 34.4H61 M47.7 39 Q50 35.8 52.3 39 M25.2 38 L23.7 38.7 M74.8 38 L76.3 38.7"/>'+
      '<path d="M28.5 36.4 Q34.2 34.9 40.7 35.9 M59.3 35.9 Q65.8 34.9 71.5 36.4" stroke="#fff" stroke-opacity=".68" stroke-width=".32"/>'+
      '</g><g data-royes-glasses="round" stroke="'+frame+'" stroke-width=".95">'+
      '<circle cx="38.4" cy="39.9" r="9.6" fill="'+lens+'"/><circle cx="61.6" cy="39.9" r="9.6" fill="'+lens+'"/><path d="M48 39 Q50 36.7 52 39 M28.8 38 L24 37 M71.2 38 L76 37" stroke-linecap="round"/></g>'+
      '<g data-royes-glasses="square" stroke="#171619" stroke-width="1.17" stroke-linejoin="round">'+
      '<rect x="27.9" y="34.1" width="20.3" height="14.7" rx="2.5" fill="'+lens+'"/><rect x="51.8" y="34.1" width="20.3" height="14.7" rx="2.5" fill="'+lens+'"/><path d="M48.2 37 Q50 35.5 51.8 37 M28 37L24 37 M72 37L76 37" stroke-linecap="round"/></g>'+
      '<g data-royes-earrings="stud"><circle cx="26.9" cy="50.5" r="1.65" fill="'+gem+'" stroke="#eeeff0" stroke-width=".39"/><circle cx="73.1" cy="50.5" r="1.65" fill="'+gem+'" stroke="#eeeff0" stroke-width=".39"/><path d="M26.9 49.4v2.2 M25.8 50.5h2.2 M73.1 49.4v2.2 M72 50.5h2.2" stroke="#fff" stroke-width=".2"/></g>'+
      '<g data-royes-earrings="gold"><circle cx="26.9" cy="50.5" r="1.65" fill="'+gold+'" stroke="#ece0af" stroke-width=".35"/><circle cx="73.1" cy="50.5" r="1.65" fill="'+gold+'" stroke="#ece0af" stroke-width=".35"/></g>'+
      '<g data-royes-earrings="hoop" stroke="'+frame+'" stroke-width=".87"><path d="M26.9 50.6c-5.6 2.1-3 8.6.9 7.9 2.4-.4 3.3-4.5 1-7.1 M73.1 50.6c5.6 2.1 3 8.6-.9 7.9-2.4-.4-3.3-4.5-1-7.1" stroke-linecap="round"/></g>'+
      '<g data-royes-hat="cowboy"><path d="M18 16 Q13.2 13.8 13.5 9.4 Q18 13.2 27 12 L31.8 12 Q36 3 42.1 3.1 Q48 2 50 6 Q52 2 57.9 3.1 Q64 3 68.2 12 L73 12 Q82 13.2 86.5 9.4 Q86.8 13.8 82 16 Q67.6 21 50 20.6 Q32.4 21 18 16Z" fill="url(#'+id+'-hat)" stroke="#593819" stroke-width=".45"/><path d="M31.5 12.1 Q50 16.9 68.5 12.1 L68.9 15.1 Q50 20.0 31.1 15.1Z" fill="#38241c"/><path d="M48.4 15.5h3.2v2.9h-3.2z" fill="'+gold+'" stroke="#ccad64" stroke-width=".3"/><path d="M17 15 Q50 23 83 15" stroke="#c69762" stroke-opacity=".7" stroke-width=".5"/></g>'+
      '<g data-royes-hat="fedora"><path d="M15 18 Q18.5 15 32 13 Q33.8 4 39.8 1.9 Q50 7 60.2 1.9 Q66.2 4 68 13 Q81.5 15 85 18 Q78 23 50 23 Q22 23 15 18Z" fill="url(#'+id+'-darkhat)" stroke="#0f1115" stroke-width=".4"/><path d="M31.8 12.8 Q50 15.4 68.2 12.8 L69 16.4 Q50 19.6 31 16.4Z" fill="#131416"/><path d="M18.4 18.3 Q50 24 81.6 18.3" stroke="#6b6968" stroke-width=".45"/></g>'+
      '<g data-royes-hat="cap"><path d="M26.3 18 C25.2 5.4 35.7 1 50 1 S74.8 5.4 73.7 18 L50 21Z" fill="url(#'+id+'-darkhat)" stroke="#17191b" stroke-width=".45"/><path d="M29 17 Q49.6 13.6 70 17 L83 21 Q85 22.8 78.2 24.0 Q59 26 41.5 23 L27 19Z" fill="#202125" stroke="#3c3c40" stroke-width=".5"/><path d="M50 1.9v13 M35 5 Q43 8.5 42 15" stroke="#666469" stroke-opacity=".55" stroke-width=".33"/><path d="M50 7l2.5 3-2.5 3-2.5-3z" fill="'+gold+'"/></g>'+
      '</svg>';
  }

  function frameFor(state, mouth, transient, reduced) {
    if (state === "happy") return 5;
    if (state === "speaking") {
      if (mouth < .11) return 0;
      if (reduced) return 2;
      if (mouth >= .66) return 3;
      if (mouth >= .35) return 4;
      return 2;
    }
    if (!reduced && transient !== null) return transient;
    return state === "thinking" ? 8 : 0;
  }

  function refresh(instance) {
    if (!instance.ready) return;
    const root = instance.root;
    root.dataset.state = instance.state;
    root.dataset.hat = instance.accessories.hat;
    root.dataset.glasses = instance.accessories.glasses;
    root.dataset.earrings = instance.accessories.earrings;
    const frame = String(frameFor(instance.state,instance.mouth,instance.transient,reducedMotion()));
    if (instance.face.dataset.frame !== frame) { instance.face.dataset.frame = frame; instance.torso.dataset.frame = frame; }
    root.dataset.pose = frame;
  }

  function queueMotion(instance) {
    if (instance.disposed) return;
    instance.timer = window.setTimeout(function tick() {
      if (instance.disposed) return;
      if (!instance.target.isConnected) { destroy(instance.target); return; }
      if (!document.hidden && !reducedMotion() && ["idle","listening","thinking","muted"].includes(instance.state)) {
        instance.cycle += 1;
        const gaze = instance.cycle % 3 === 0 && instance.state !== "thinking";
        instance.transient = gaze ? (instance.cycle % 2 ? 6 : 7) : 1;
        refresh(instance);
        instance.clearTimer = window.setTimeout(() => {
          instance.transient = null;
          refresh(instance);
        }, gaze ? 760 : 145);
      }
      queueMotion(instance);
    }, 2600 + Math.random() * 2600);
  }

  function mount(target) {
    if (!target || !target.appendChild) return null;
    if (instances.has(target)) return instances.get(target);
    const root = document.createElement("span");
    const head = document.createElement("span");
    const face = document.createElement("span");
    root.className="royes-visual";
    head.className="royes-visual-head";
    face.className="royes-visual-face";
    root.setAttribute("aria-hidden","true");
    head.appendChild(face);
    const torso = document.createElement("span");
    torso.className="royes-visual-face royes-visual-torso";
    torso.setAttribute("aria-hidden","true");
    head.appendChild(torso);
    const accessories = document.createElement("span");
    accessories.className="royes-visual-layer";
    accessories.innerHTML = accessoriesSvg("royes-visual-"+(++serial));
    head.appendChild(accessories);
    root.appendChild(head);
    const instance = {target,root,face,torso,state:"idle",mouth:0,accessories:normalize(null),transient:null,
      timer:0,clearTimer:0,ready:false,disposed:false,cycle:0};
    instances.set(target,instance);
    const preload = new Image();
    preload.onload = () => {
      if (instance.disposed || instances.get(target)!==instance) return;
      instance.ready=true;
      target.replaceChildren(root);
      target.classList.add("royes-visual-host");
      target.dataset.visualStatus="ready";
      refresh(instance);
      queueMotion(instance);
    };
    preload.onerror = () => {
      if (!instance.disposed) target.dataset.visualStatus="fallback";
    };
    preload.src=atlasURL;
    return instance;
  }

  function render(target,state,mouth,accessories) {
    const instance = instances.get(target) || mount(target);
    if (!instance || instance.disposed) return;
    const nextState = states.has(state) ? state : "idle";
    if (instance.state !== nextState) {
      instance.transient=null;
      window.clearTimeout(instance.clearTimer);
    }
    instance.state = nextState;
    instance.mouth = nextState==="speaking" && typeof mouth==="number" && Number.isFinite(mouth)
      ? Math.max(0,Math.min(1,mouth)) : 0;
    instance.accessories = normalize(accessories);
    refresh(instance);
  }

  function destroy(target) {
    const instance = instances.get(target);
    if (!instance) return;
    instance.disposed = true;
    window.clearTimeout(instance.timer);
    window.clearTimeout(instance.clearTimer);
    if (instance.root.parentNode===target) instance.root.remove();
    target.classList.remove("royes-visual-host");
    delete target.dataset.visualStatus;
    instances.delete(target);
  }

  window.RoyesAvatarVisual = Object.freeze({mount,render,destroy});
})();
