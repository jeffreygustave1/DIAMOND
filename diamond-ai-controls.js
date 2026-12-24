(() => {
  const GIF = "https://diamondchat.pages.dev/diamondchat-original.gif";
  const VERSION = "https://diamondchat.pages.dev/api/version";
  let release = null;
  const css = document.createElement("style");
  css.textContent = `
    #sendMenu,.screen-share-menu{width:270px!important;min-width:270px!important;padding:7px!important;border:1px solid rgba(213,185,139,.38)!important;border-radius:16px!important;background:rgba(35,32,29,.98)!important;box-shadow:0 14px 42px #000b!important;backdrop-filter:blur(18px)!important;-webkit-backdrop-filter:blur(18px)!important}
    #sendMenu button,.screen-share-menu button{display:flex!important;align-items:flex-start!important;gap:11px!important;width:100%!important;padding:11px 10px!important;border:0!important;border-radius:10px!important;background:transparent!important;color:#eee5da!important;text-align:left!important;box-shadow:none!important;font:inherit!important;white-space:normal!important}
    #sendMenu button[hidden],.screen-share-menu button[hidden]{display:none!important}\n    #sendMenu button:hover,.screen-share-menu button:hover{background:rgba(255,255,255,.07)!important}
    #sendMenu button+button,.screen-share-menu button+button{border-top:0!important}
    #sendMenu strong,.screen-share-menu strong{display:block!important;font-size:12px!important;font-weight:650!important}
    #sendMenu small,.screen-share-menu small{display:block!important;margin-top:3px!important;color:#a99d8f!important;font-size:10px!important;line-height:1.4!important}
    #composeScreenShare{position:relative!important;display:grid!important;place-items:center!important;flex:0 0 46px!important;width:46px!important;min-width:46px!important;height:46px!important;padding:0!important;overflow:hidden!important;border-radius:50%!important;font-size:0!important}
    #composeScreenShare img{display:block!important;width:44px!important;height:44px!important;max-width:44px!important;max-height:44px!important;object-fit:cover!important;border-radius:50%!important;pointer-events:none!important}
    #composeScreenShare.active,#send.live{border-color:#e0c28a!important;box-shadow:0 0 0 3px rgba(216,183,126,.12),0 2px 14px rgba(216,183,126,.18)!important}
    @media(max-width:720px){#composeScreenShare{flex-basis:42px!important;width:42px!important;min-width:42px!important;height:42px!important}#composeScreenShare img{width:38px!important;height:38px!important;max-width:38px!important;max-height:38px!important}}
  `;
  document.head.append(css);

  function setMenuItem(button, title, detail) {
    if (!button) return;
    const heading = button.querySelector("strong");
    if (heading) heading.textContent = title;
    else if (button.textContent.trim() !== title) button.textContent = title;
    const description = button.querySelector("small");
    if (description && description.textContent !== detail) description.textContent = detail;
  }

  function install() {
    const chatButton = document.getElementById("send");
    const siteButton = document.getElementById("composeScreenShare");
    const liveButton = document.getElementById("sendLiveScreen") || document.getElementById("allowWebsiteVision");
    const chatLive = Boolean(chatButton?.classList.contains("live"));
    const siteLive = Boolean(document.getElementById("allowWebsiteVision")?.textContent.trim().toLowerCase().startsWith("end"));
    const isActive = chatButton
      ? Boolean(chatButton.classList.contains("sharing"))
      : Boolean(siteButton?.classList.contains("active"));
    const isLive = chatButton ? chatLive : siteLive;
    for (const button of [chatButton, siteButton]) {
      if (!button) continue;
      if (!button.querySelector("img[data-diamond-controls]")) {
        const image = document.createElement("img");
        image.src = GIF;
        image.alt = "";
        image.setAttribute("aria-hidden", "true");
        image.dataset.diamondControls = "true";
        button.replaceChildren(image);
      }
      const label = button.dataset.diamondOptions==="true" ? (isActive?"Open Diamond options; screen sharing active":"Open Diamond options") : isLive ? "End live" : isActive ? "End screen sharing" : "Open screen-sharing options";
      button.setAttribute("aria-label", label);
      button.title = label;
    }

    const selectedTab = document.getElementById("sendSelectedTab") || document.getElementById("shareBrowserTab");
    setMenuItem(selectedTab, "Share a selected tab", "Choose any browser tab in the browser picker.");
    const plusScreen = document.getElementById("plusScreen");
    if (plusScreen) {
      const title = plusScreen.querySelector("strong");
      const detail = plusScreen.querySelector("small");
      if (title) title.textContent = "Share a selected tab";
      if (detail) detail.textContent = "Choose a browser tab to share.";
    }

    setMenuItem(liveButton, isLive ? "End Live" : "Allow Live",
      isLive ? "Stop DIAMOND's live view." : "Choose a browser tab. Diamond analyzes changing screen content until you stop sharing.");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", install, { once: true });
  } else {
    install();
  }


  // Each host keeps its actual action handlers, but visible assistant mode copy is
  // driven by the canonical engine catalog. Do not infer premium access from it.
  function syncModeCopy() {
    if (!release?.modes?.length) return;
    const catalog = new Map(release.modes.map(mode => [mode.id, mode]));
    for (const button of document.querySelectorAll("#modeMenu [data-mode], #aiModeMenu [data-ai-mode]")) {
      const mode = catalog.get(button.dataset.mode || button.dataset.aiMode);
      if (!mode) continue;
      const title = button.querySelector("strong");
      if (title) {
        const labelNode = [...title.childNodes].find(node => node.nodeType === 3 && node.nodeValue.trim());
        if (labelNode && labelNode.nodeValue.trim() !== mode.label) labelNode.nodeValue = mode.label;
        else if (!title.childNodes.length) title.textContent = mode.label;
      }
      else if (button.firstChild?.nodeType === 3 && button.firstChild.nodeValue.trim() !== mode.label) button.firstChild.nodeValue = mode.label;
      const detail = button.querySelector("small");
      if (detail) {
        const detailNode = [...detail.childNodes].find(node => node.nodeType === 3 && node.nodeValue.trim());
        if (detailNode && detailNode.nodeValue.trim() !== mode.description) detailNode.nodeValue = mode.description;
        else if (!detail.childNodes.length) detail.textContent = mode.description;
      }
    }
    const currentSite = document.getElementById("aiModeCurrentLabel");
    const selectedSite = document.querySelector("#aiModeMenu [aria-checked='true']");
    const siteMode = catalog.get(selectedSite?.dataset?.aiMode);
    if (currentSite && siteMode && currentSite.textContent !== siteMode.label) currentSite.textContent = siteMode.label;
    const currentChat = document.getElementById("modeButton");
    if (currentChat) {
      let selected = "auto";
      try { selected = currentChat.dataset.selectedMode || localStorage.getItem("dc-response-mode") || "auto"; } catch {}
      const mode = catalog.get(selected);
      if (mode && currentChat.firstChild?.nodeType === 3) {
        const label = mode.label + " ";
        if (currentChat.firstChild.nodeValue !== label) currentChat.firstChild.nodeValue = label;
      }
    }
  }

  async function refreshRelease() {
    try {
      const response = await fetch(VERSION, { cache: "no-store", credentials: "omit" });
      if (!response.ok) return;
      const value = await response.json();
      if (!Array.isArray(value.modes) || !value.modes.every(mode => typeof mode.id === "string" && typeof mode.label === "string" && typeof mode.description === "string")) return;
      release = value;
      window.DiamondChatSharedRelease = Object.freeze(value);
      syncModeCopy();
      window.dispatchEvent(new CustomEvent("diamondchat:release", { detail: value }));
    } catch { /* Host controls remain usable if the release service is offline. */ }
  }

  document.addEventListener("click", event => {
    if (event.target?.closest?.("#modeMenu [data-mode], #aiModeMenu [data-ai-mode]")) queueMicrotask(syncModeCopy);
  });
  refreshRelease();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshRelease(); });

  const observer = new MutationObserver(install);
  const chatButton = document.getElementById("send");
  const siteButton = document.getElementById("composeScreenShare");
  const liveButton = document.getElementById("allowWebsiteVision");
  if (chatButton) observer.observe(chatButton, { attributes: true, attributeFilter: ["class"] });
  if (siteButton) observer.observe(siteButton, { attributes: true, attributeFilter: ["class"] });
  if (liveButton) observer.observe(liveButton, { childList: true, characterData: true, subtree: true });
})();
