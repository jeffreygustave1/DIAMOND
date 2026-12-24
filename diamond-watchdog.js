/* DIAMOND Watchdog — canonical, opt-in browser diagnostics. No telemetry is uploaded. */
(() => {
  "use strict";
  const VERSION = "2026.12.24.4";
  const DISPLAY_KEY="diamond-watchdog-display-v1";
  const DISPLAY_MODES=new Set(["icon","inline","stacked"]);
  const displayValue=(value,fallback="inline")=>DISPLAY_MODES.has(value)?value:DISPLAY_MODES.has(fallback)?fallback:"inline";
  const MAX = 80;
  const TYPES = new Set(["javascript-error", "unhandled-rejection", "resource-failure", "http-failure", "network-failure", "health-check"]);
  const resourceNames = new Set(["SCRIPT","LINK","IMG","VIDEO","AUDIO","SOURCE","IFRAME"]);
  const scriptUrl = typeof document !== "undefined" && document.currentScript?.src;
  const assetBase = scriptUrl ? new URL(".", scriptUrl).href : "https://diamondchat.pages.dev/";
  const logoUrl = new URL("diamond-watchdog.gif", assetBase).href;

  function createCollector(host, options = {}) {
    const eligible = () => { try { return options.isMember?.() === true; } catch { return false; } };
    const update = () => { try { options.onChange?.(); } catch {} };
    const original = host.fetch;
    const request = (...args) => Reflect.apply(original, host, args);
    let entries = [], started = false, wrapped = null, activeCheck = null;
    const origin = host.location.origin;
    const timing = () => host.performance?.now?.() ?? Date.now();
    const statusValue = value => Number.isInteger(value) && value >= 100 && value <= 599 ? value : null;
    const durationValue = value => Number.isFinite(value) && value >= 0 ? Math.round(Math.min(value, 60000)) : null;
    function record(type, meta = {}) {
      if (!eligible() || !TYPES.has(type)) return;
      // Allow-list scalar metadata only: no raw errors, URL paths, queries, bodies,
      // DOM text, usernames, cookies, headers, account IDs, or clicked elements.
      const safe = { type, time: new Date().toISOString() };
      const status = statusValue(meta.status), ms = durationValue(meta.ms);
      if (status !== null) safe.status = status;
      if (ms !== null) safe.duration_ms = ms;
      if (resourceNames.has(meta.resource)) safe.resource = meta.resource.toLowerCase();
      if (["reachable","response-error","unavailable","timeout"].includes(meta.outcome)) safe.outcome = meta.outcome;
      entries.push(safe);
      if (entries.length > MAX) entries.shift();
      update();
    }
    const sameOrigin = input => {
      try {
        const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url, origin);
        return url.origin === origin && (url.protocol === "https:" || url.protocol === "http:");
      } catch { return false; }
    };
    const onError = event => {
      if (!started) return;
      if (event.target && event.target !== host) {
        const tag = event.target.tagName;
        if (!resourceNames.has(tag)) return;
        record("resource-failure", { resource: tag });
      } else record("javascript-error");
    };
    const onRejection = () => { if (started) record("unhandled-rejection"); };
    function start() {
      if (!eligible()) return false;
      if (started) return true;
      if (typeof original !== "function") return false;
      started = true;
      host.addEventListener("error", onError, true);
      host.addEventListener("unhandledrejection", onRejection);
      // Observe outcomes, not request data. Preserve responses/errors and restore only our wrapper.
      const previous = host.fetch;
      wrapped = async function(...args) {
        const local = sameOrigin(args[0]);
        const at = timing();
        try {
          const response = await Reflect.apply(previous, this, args);
          if (started && local && !response.ok && response.type !== "opaque") record("http-failure", { status: response.status, ms: timing() - at });
          return response;
        } catch (error) {
          if (started && local && error?.name !== "AbortError") record("network-failure", { ms: timing() - at });
          throw error;
        }
      };
      wrapped.restore = previous;
      host.fetch = wrapped;
      update();
      return true;
    }
    function stop() {
      if (!started) return;
      started = false;
      host.removeEventListener("error", onError, true);
      host.removeEventListener("unhandledrejection", onRejection);
      if (host.fetch === wrapped) host.fetch = wrapped.restore;
      wrapped = null;
      update();
    }
    function clear() {
      activeCheck?.abort();
      activeCheck = null;
      entries = [];
      update();
    }
    function syncEligibility() { if (!eligible()) { stop(); clear(); } }
    function snapshot() {
      if (!eligible()) return null;
      const counts = {};
      for (const entry of entries) counts[entry.type] = (counts[entry.type] || 0) + 1;
      const nav = host.performance?.getEntriesByType?.("navigation")?.[0];
      return {
        schema: "diamond-watchdog-local-v1", version: VERSION, site: origin,
        captured_at: new Date().toISOString(), recording: started,
        event_count: entries.length, event_type_counts: counts,
        page_load_ms: durationValue(nav?.duration),
        recent_events: entries.map(e => ({ ...e })),
        scope: "Current browser tab only. Not a server audit, uptime guarantee or background monitor."
      };
    }
    async function check() {
      if (!eligible() || activeCheck) return null;
      // No caller-supplied URL. No remote proxying, login credentials, redirects, or response bodies.
      const controller = new AbortController();
      activeCheck = controller;
      const timeout = setTimeout(() => controller.abort(), 5000);
      const at = timing();
      try {
        const response = await request(new URL("/", origin).href, {
          method: "HEAD", credentials: "omit", redirect: "error", cache: "no-store", signal: controller.signal
        });
        const result = { outcome: response.ok ? "reachable" : "response-error", status: statusValue(response.status), ms: timing() - at };
        if (activeCheck === controller) record("health-check", result);
        return result;
      } catch {
        const result = { outcome: controller.signal.aborted ? "timeout" : "unavailable", ms: timing() - at };
        if (activeCheck === controller) record("health-check", result);
        return result;
      } finally {
        clearTimeout(timeout);
        if (activeCheck === controller) activeCheck = null;
      }
    }
    return Object.freeze({ start, stop, clear, syncEligibility, snapshot, check, isRecording: () => started });
  }

  function installStyle(doc) {
    if (doc.getElementById("diamond-watchdog-style")) return;
    const style = doc.createElement("style");
    style.id = "diamond-watchdog-style";
    style.textContent = `
      button.diamond-watchdog-launch{display:flex;align-items:center;gap:7px;min-height:44px;width:100%;line-height:1.15;padding:4px 10px!important;text-align:left;cursor:pointer}
      button.diamond-watchdog-launch[hidden]{display:none!important}
      .diamond-watchdog-gem{position:relative;display:block;width:32px;height:32px;flex:0 0 32px;overflow:hidden}
      .diamond-watchdog-gem img{position:absolute;left:50%;top:50%;margin-left:-70px;margin-top:-44.24px;width:140px;height:88.48px;max-width:none!important;max-height:none!important;object-fit:contain;transform:none!important;filter:none!important}
      .diamond-watchdog-launch .dw-wordmark{font:600 11px/1.25 system-ui,sans-serif;letter-spacing:.4px;min-width:0;white-space:normal;overflow-wrap:normal}
      .diamond-watchdog-launch .dw-badge{margin-left:auto;white-space:nowrap;font:10px system-ui;color:var(--muted,#a59c91)}
      button.diamond-watchdog-launch.dw-compact{position:relative;flex:0 0 44px;width:44px!important;min-width:44px;height:44px;padding:0!important;justify-content:center;gap:0;background:transparent!important}
      /* Inline is a single unbreakable optical unit: host styles must not turn
         its two word spans into blocks or force the launcher below its contents. */
      button.diamond-watchdog-launch.dw-inline{display:inline-flex!important;flex-wrap:nowrap!important;align-items:center!important;justify-content:flex-start;box-sizing:border-box;flex:0 0 auto!important;width:max-content!important;min-width:max-content!important;max-width:none!important;gap:6px;padding:4px 6px!important}
      button.diamond-watchdog-launch.dw-inline>.dw-wordmark{display:inline-flex!important;flex:0 0 auto!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;gap:.24em;width:max-content!important;min-width:max-content!important;max-width:none!important;white-space:nowrap!important;overflow-wrap:normal!important;word-break:normal!important;line-height:1.15!important;font-size:clamp(9px,2.8vw,11px)}
      button.diamond-watchdog-launch.dw-inline>.dw-wordmark>span{display:inline!important;flex:none!important;width:auto!important;min-width:0!important;max-width:none!important;white-space:nowrap!important;overflow-wrap:normal!important;word-break:normal!important;line-height:inherit!important}
      button.diamond-watchdog-launch.dw-inline>.dw-badge{flex:0 0 auto;margin-left:0;font-size:9px}
      button.diamond-watchdog-launch.dw-inline>.dw-badge:empty{display:none!important}
      button.diamond-watchdog-launch.dw-stacked>.dw-wordmark{display:flex!important;flex-direction:column!important;line-height:1.05!important;white-space:nowrap!important}
      .dw-compact .dw-wordmark{display:none!important}.dw-compact .dw-badge{position:absolute;right:0;bottom:1px;margin:0;font-size:9px;color:var(--gold,#d8b77e)}
      .diamond-watchdog-dialog{box-sizing:border-box;width:min(570px,calc(100% - 28px));max-height:calc(100dvh - 36px);overflow:auto;overscroll-behavior:contain;border:1px solid rgba(216,183,126,.34);border-radius:20px;padding:22px;color:var(--text,#f2efeb);background:var(--panel,#191715);font:14px/1.55 system-ui,sans-serif;box-shadow:0 25px 96px #0009}
      .diamond-watchdog-dialog::backdrop{background:rgba(0,0,0,.65);backdrop-filter:blur(5px)}
      .diamond-watchdog-dialog [hidden]{display:none!important}
      .diamond-watchdog-dialog .dw-header{display:flex;align-items:center;gap:10px;justify-content:space-between;margin:0 0 10px}
      .diamond-watchdog-dialog h2{font:400 26px Georgia,serif;letter-spacing:.015em;margin:0;color:var(--gold,#d8b77e)}
      .diamond-watchdog-dialog .dw-eyebrow{font-size:10px;letter-spacing:.16em;color:var(--muted,#a59c91);margin:0}
      .diamond-watchdog-dialog p{font-size:12px;color:var(--muted,#b7aa9b);margin:9px 0}
      .diamond-watchdog-dialog .dw-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
      .diamond-watchdog-dialog button{background:rgba(216,183,126,.09);border:1px solid rgba(216,183,126,.37);color:var(--text,#eee5da);padding:10px 13px;min-height:42px;border-radius:10px;cursor:pointer;font:600 12px system-ui,sans-serif}
      .diamond-watchdog-dialog button[data-start],.diamond-watchdog-dialog button[data-signin]{background:#d8b77e;color:#21190e}
      .diamond-watchdog-dialog button:disabled{opacity:.5;cursor:not-allowed}
      .diamond-watchdog-dialog [data-display-controls]{margin:16px 0;padding:10px;border:1px solid rgba(216,183,126,.24);border-radius:12px}
      .diamond-watchdog-dialog [data-display-controls] legend{font:600 12px system-ui;color:var(--gold,#d8b77e)}
      .diamond-watchdog-dialog [data-display-controls] button[aria-pressed="true"]{border-color:#d8b77e;color:var(--gold,#d8b77e)}
      .diamond-watchdog-dialog [data-display-controls] button:focus-visible{outline:2px solid #d8b77e;outline-offset:2px}
      .diamond-watchdog-dialog .dw-state{display:flex;gap:8px;align-items:center;border:1px solid var(--line,#39322c);border-radius:12px;padding:10px 12px;min-height:40px}
      .diamond-watchdog-dialog .dw-state i{height:8px;width:8px;border-radius:50%;background:#807b73;flex:0 0 8px}
      .diamond-watchdog-dialog .dw-state[data-running="true"] i{background:#70cc90;box-shadow:0 0 10px #70cc9088}
      .diamond-watchdog-dialog pre{font:11px/1.55 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;max-height:230px;overflow:auto;color:var(--text,#e5ddd0);background:rgba(125,115,99,.09);border:1px solid var(--line,#39322c);border-radius:10px;padding:12px;margin:10px 0}
      .diamond-watchdog-dialog details{border-top:1px solid var(--line,#39322c);margin:18px 0 0;padding-top:12px;font-size:12px}
      .diamond-watchdog-dialog summary{cursor:pointer;color:var(--gold,#d8b77e)}
      @media(max-width:520px){.diamond-watchdog-dialog{padding:16px;border-radius:16px}.diamond-watchdog-dialog h2{font-size:22px}.diamond-watchdog-dialog .dw-actions button{flex:1 1 auto}}
    `;
    doc.head.appendChild(style);
  }

  function applyDisplayClass(button,display){button.classList.toggle("dw-compact",display==="icon");button.classList.toggle("dw-inline",display==="inline");button.classList.toggle("dw-stacked",display==="stacked");button.dataset.dwDisplay=display}
  function renderArtwork(button,display){button.classList.add("diamond-watchdog-launch");button.innerHTML='<span class="diamond-watchdog-gem" aria-hidden="true"><img alt=""></span><span class="dw-wordmark" aria-hidden="true"><span>DIAMOND</span> <span>WATCHDOG</span></span><span class="dw-badge" aria-hidden="true"></span>';button.querySelector("img").src=logoUrl;applyDisplayClass(button,display)}
  function renderPreview(button,mode){if(!button||button.dataset.diamondWatchdogMounted)return false;installStyle(button.ownerDocument);renderArtwork(button,displayValue(mode));button.disabled=true;button.type="button";button.setAttribute("aria-label","Watchdog appearance preview");return true}
  function mount(options = {}) {
    const host = options.host || window, doc = host.document, launcher = options.launchButton;
    if (!launcher || !doc || launcher.dataset.diamondWatchdogMounted) return null;
    installStyle(doc);
    const launchers = [];const defaultDisplay=displayValue(options.defaultDisplayMode),fixedDisplay=options.lockDisplayMode===true;let activeLauncher=null,display=displayValue(fixedDisplay?options.displayMode:defaultDisplay,defaultDisplay),preferenceLoaded=false;
    const dialog = doc.createElement("dialog");
    dialog.className = "diamond-watchdog-dialog";
    dialog.setAttribute("aria-label", "Diamond Watchdog");
    dialog.innerHTML = '<header class="dw-header"><div><p class="dw-eyebrow">DIAMOND WORKSPACE · DIAGNOSTICS</p><h2>Diamond Watchdog</h2></div><button type="button" data-close aria-label="Close Watchdog">Close</button></header><section data-locked hidden><p>Sign in to your DIAMOND account to use Watchdog. No diagnostics have been collected.</p><button type="button" data-signin>Sign in to DIAMOND</button></section><section data-member hidden><p>Find browser-side errors and check the current website. Diagnostics stay in this tab until you choose to share them. Nothing is sent in the background.</p><fieldset data-display-controls><legend>Display preference</legend><div class="dw-actions"><button type="button" data-display-inline aria-pressed="true">Display GIF + DIAMOND WATCHDOG</button><button type="button" data-display-stacked aria-pressed="false">Display GIF + stacked DIAMOND / WATCHDOG</button><button type="button" data-display-icon aria-pressed="false">Display GIF only</button></div><p>Choose how this launcher appears on this website. The diagnostic controls do not change.</p></fieldset><div class="dw-state" data-state data-running="false"><i aria-hidden="true"></i><span data-state-text>Recording off</span></div><div class="dw-actions"><button type="button" data-start>Start diagnostics</button><button type="button" data-stop hidden>Stop diagnostics</button><button type="button" data-check>Check this website</button><button type="button" data-clear>Clear report</button></div><p data-status role="status" aria-live="polite">Start diagnostics before reproducing an issue.</p><pre data-report aria-label="Local diagnostic report"></pre><div class="dw-actions"><button type="button" data-copy>Copy report</button><button type="button" data-download>Download report</button><button type="button" data-review>Review with Diamond</button></div><details><summary>Use Watchdog on your website</summary><p>Website owners can install the canonical, opt-in widget on their own site. It checks that browser session only and does not require sharing access to your visitors or logs. Ask your site owner or member-session administrator to configure its access.</p><p data-integration></p><button type="button" data-copy-url>Copy integration script URL</button><button type="button" data-integrate hidden>Add to website</button></details><p>No scheduled checks or arbitrary remote website scans are active. A clear report does not prove your site is error-free.</p></section>';
    doc.body.appendChild(dialog);
    const el = name => dialog.querySelector("[data-" + name + "]");
    el("integration").textContent = new URL("diamond-watchdog.js", assetBase).href;
    if (options.reviewLabel) el("review").textContent = String(options.reviewLabel).slice(0, 80);
    const eligible = () => { try { return options.isMember?.() === true; } catch { return false; } };
    const collector = createCollector(host, { isMember: eligible, onChange: render });
    const v = { checking: false };
    function syncDisplay(member){if(fixedDisplay)return;if(!member){display=defaultDisplay;preferenceLoaded=false;return}if(!preferenceLoaded){preferenceLoaded=true;try{display=displayValue(host.localStorage?.getItem(DISPLAY_KEY),defaultDisplay)}catch{display=defaultDisplay}}}
    function setDisplay(value){if(!eligible()||fixedDisplay||!DISPLAY_MODES.has(value))return false;display=value;preferenceLoaded=true;try{host.localStorage?.setItem(DISPLAY_KEY,value)}catch{}render();return true}
    function render() {
      const member = eligible();syncDisplay(member);
      const report = member ? collector.snapshot() : null;
      for(const item of launchers){
        applyDisplayClass(item.button,display);
        if(item.hideWhenUnavailable){
          item.button.hidden=!member;item.button.disabled=!member;
          if(member)item.button.removeAttribute("aria-hidden");else item.button.setAttribute("aria-hidden","true");
        }
        item.button.querySelector(".dw-badge").textContent=report?.recording?"● "+report.event_count:"";
      }
      if(!member&&(options.hideWhenUnavailable===true||activeLauncher?.hideWhenUnavailable))close();
      el("display-controls").hidden=fixedDisplay||!member;el("display-inline").setAttribute("aria-pressed",String(display==="inline"));el("display-stacked").setAttribute("aria-pressed",String(display==="stacked"));el("display-icon").setAttribute("aria-pressed",String(display==="icon"));
      el("locked").hidden = member || options.hideWhenUnavailable === true;
      el("member").hidden = !member;
      el("state").dataset.running = String(!!report?.recording);
      el("state-text").textContent = report?.recording ? "Recording in this tab · " + report.event_count + " events" : "Recording off · " + (report?.event_count || 0) + " events";
      el("start").hidden = !!report?.recording;
      el("stop").hidden = !report?.recording;
      el("check").disabled = v.checking;
      el("report").textContent = report ? JSON.stringify(report, null, 2) : "";
      el("review").hidden = typeof options.onReviewReport !== "function";
      el("signin").hidden = typeof options.onSignIn !== "function";
    }
    function close() { if (dialog.open) dialog.close(); }
    function openFrom(item){
      collector.syncEligibility();render();
      if((item?.hideWhenUnavailable||options.hideWhenUnavailable===true)&&!eligible())return false;
      if(dialog.open)return true;
      try{if(typeof item?.beforeOpen==="function"&&item.beforeOpen()===false)return false;}catch{return false;}
      // Recheck eligibility after host closes its own modal.
      if((item?.hideWhenUnavailable||options.hideWhenUnavailable===true)&&!eligible())return false;
      activeLauncher=item||null;dialog.showModal();return true;
    }
    function open(){return openFrom(launchers[0]);}
    function addLauncher(button,{beforeOpen,restoreFocus,compact=false,hideWhenUnavailable=true}={}){
      if(!button||button.dataset.diamondWatchdogMounted)return false;
      button.dataset.diamondWatchdogMounted="true";
      button.classList.add("diamond-watchdog-launch");
      button.type="button";button.setAttribute("aria-haspopup","dialog");button.setAttribute("aria-label","Diamond Watchdog");button.title="Diamond Watchdog";
      renderArtwork(button,display);
      const item={button,beforeOpen,restoreFocus,hideWhenUnavailable:hideWhenUnavailable===true};launchers.push(item);
      button.addEventListener("click",()=>openFrom(item));render();return true;
    }
    addLauncher(launcher,{beforeOpen:options.beforeOpen,restoreFocus:options.restoreFocus,compact:options.compact===true,hideWhenUnavailable:options.hideWhenUnavailable===true});
    dialog.addEventListener("close",()=>{const item=activeLauncher;activeLauncher=null;if(!item)return;
      try{if(typeof item.restoreFocus==="function")item.restoreFocus();else if(!item.button.hidden&&!item.button.disabled&&item.button.isConnected!==false)item.button.focus?.();}catch{}
    });
    host.addEventListener("pagehide", () => { collector.stop(); collector.clear(); });
    host.addEventListener("storage",event=>{if(!fixedDisplay&&eligible()&&event.key===DISPLAY_KEY){display=displayValue(event.newValue,defaultDisplay);preferenceLoaded=true;render()}});
    el("display-inline").onclick=()=>setDisplay("inline");el("display-stacked").onclick=()=>setDisplay("stacked");el("display-icon").onclick=()=>setDisplay("icon");
    el("close").addEventListener("click", close);
    el("signin").addEventListener("click", () => { close(); options.onSignIn?.(); });
    const text = () => { const r = collector.snapshot(); return r ? JSON.stringify(r, null, 2) : ""; };
    const message = value => { el("status").textContent = value; };
    el("start").onclick = () => { if (collector.start()) message("Recording started. Reproduce the issue in this tab."); };
    el("stop").onclick = () => { collector.stop(); message("Recording stopped. Your report remains until you clear it or leave this tab."); };
    el("clear").onclick = () => { collector.clear(); message("Report cleared."); };
    el("check").onclick = async () => {
      if (!eligible() || v.checking) return;
      v.checking = true; render(); message("Checking this website’s public root page…");
      const result = await collector.check();
      v.checking = false; render();
      if (!eligible() || !result) return;
      message(result.outcome === "reachable" ? "Root page responded (HTTP " + result.status + ", " + Math.round(result.ms) + " ms)." : result.outcome === "response-error" ? "Root page returned HTTP " + result.status + "." : "No readable root response. A timeout, redirect, or network policy may be the cause.");
    };
    async function copy(value, success) {
      if (!eligible() || !value) return;
      try { await host.navigator.clipboard.writeText(value); message(success); }
      catch { message("Clipboard unavailable. Select the report manually or use Download."); }
    }
    el("copy").onclick = () => copy(text(), "Report copied. Share it only with people you trust.");
    el("copy-url").onclick = () => copy(el("integration").textContent, "Canonical script URL copied.");
    el("integrate").hidden=typeof options.onIntegrate!=="function";el("integrate").onclick=()=>{if(eligible()&&typeof options.onIntegrate==="function"){close();options.onIntegrate()}};
    el("download").onclick = () => {
      const value = text(); if (!value) return;
      const url = URL.createObjectURL(new Blob([value], { type: "application/json" }));
      const a = doc.createElement("a"); a.href = url; a.download = "diamond-watchdog-report.json";
      doc.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      message("Your local report was prepared for download.");
    };
    el("review").onclick = () => {
      const value = text(); if (!value || !eligible() || typeof options.onReviewReport !== "function") return;
      close(); options.onReviewReport(value);
    };
    render();
    return Object.freeze({ open, close, addLauncher, get displayMode(){return display}, setDisplayMode:setDisplay, syncEligibility: () => { collector.syncEligibility(); render(); }, stop: collector.stop, version: VERSION });
  }

  globalThis.DiamondWatchdog = Object.freeze({ version: VERSION, createCollector, mount, renderPreview });
})();
