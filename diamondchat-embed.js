/* Canonical DiamondChat host component. Product wrappers own placement; this file owns panel UI. */
(() => {
  "use strict";
  const RELEASE_ENDPOINT = "https://diamondchat.pages.dev/api/version";
  const LOGO = "https://diamondchat.pages.dev/api/brand-logo";
  const FALLBACK = [{ id: "auto", label: "Auto", description: "Balanced everyday answers", access: "free" }];
  const bounded = (text, size) => typeof text === "string" ? text.trim().slice(0, size) : "";
  const cleanHistory = (history) => (Array.isArray(history) ? history : []).filter(item =>
    item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .slice(-8).map(item => ({ role: item.role, content: bounded(item.content, 6000) }));
  function sameOriginEndpoint(path, origin) {
    if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) throw new Error("The assistant endpoint must be a same-origin path.");
    const u = new URL(path, origin);
    if (u.origin !== origin || u.username || u.password || u.hash) throw new Error("The assistant endpoint must be a same-origin path.");
    return u.pathname + u.search;
  }
  function normalizeCatalog(value) {
    if (!Array.isArray(value)) return FALLBACK.slice();
    const result = [], ids = new Set();
    for (const entry of value) {
      if (!entry || !/^[a-z][a-z0-9_-]{0,39}$/.test(entry.id || "") || ids.has(entry.id) ||
          typeof entry.label !== "string" || !["free", "premium"].includes(entry.access)) continue;
      ids.add(entry.id);
      result.push({ id: entry.id, label: bounded(entry.label, 80), description: bounded(entry.description, 220), access: entry.access });
    }
    if (!result.some(mode => mode.id === "auto" && mode.access === "free")) return FALLBACK.slice();
    return result;
  }
  function selectMode(id, catalog, capabilities = []) {
    const mode = catalog.find(value => value.id === id);
    // UI gating is advisory only. The authenticated host server MUST reject unauthorized premium requests.
    return mode && (mode.access === "free" || capabilities.includes(mode.id)) ? mode.id : "auto";
  }
  // Only frames/attachments explicitly provided by the host after its own
  // user-initiated chooser are forwarded. The component never starts capture.
  function normalizeMedia(context = {}) {
    context = context && typeof context === "object" ? context : {};
    const validImage = value => typeof value === "string" && /^data:image\/(?:jpeg|png|webp);base64,/i.test(value);
    const images = context.attachmentsConfirmed === true && Array.isArray(context.images) ? context.images.slice() : [];
    const attachmentText = context.attachmentsConfirmed === true ? bounded(context.attachmentText, 12000) : "";
    const screenShareActive = context.screenShareActive === true;
    const screenshotAttached = context.screenshotAttached === true;
    const screenImage = (screenShareActive || screenshotAttached) && typeof context.screenImage === "string" ? context.screenImage : "";
    if (images.length > 4 || images.some(image => !validImage(image))) throw new Error("Choose up to four supported JPEG, PNG or WebP images.");
    if ((screenShareActive || screenshotAttached) && !screenImage && images.length === 0) throw new Error("No shared screen image is available. Restart the browser sharing control.");
    if (screenImage && !validImage(screenImage)) throw new Error("Unsupported screen capture format.");
    const all = screenImage && !images.includes(screenImage) ? [screenImage,...images] : images;
    if (all.length > 4 || all.reduce((size,image)=>size+image.length,0)>14000000) throw new Error("The attached media is too large.");
    return {images, attachmentText, screenImage, screenShareActive, screenshotAttached,
      liveScreenMode: screenShareActive && context.liveScreenMode===true,
      screenContext: screenShareActive || screenshotAttached ? bounded(context.screenContext,1800) : "" };
  }
  function createChatWorkspaceAdapter({ origin = location.origin, fetcher = globalThis.fetch.bind(globalThis) } = {}) {
    const request = async (path, init = {}) => {
      const response=await fetcher(sameOriginEndpoint(path,origin),{...init,credentials:"same-origin",cache:"no-store"});
      let data={};try{data=await response.json();}catch{}
      if(!response.ok)throw new Error(bounded(data.error,400)||"The host workspace is unavailable.");
      return data;
    };
    return Object.freeze({
      // Call session() only when opening the established workspace. No automatic session creation.
      session: async () => {const data=await request("/api/session");return {workspace:data.workspace==="member"?"member":"guest",authenticated:data.authenticated===true};},
      listConversations: async () => {const data=await request("/api/conversations");return Array.isArray(data.conversations)?data.conversations:[];},
      conversation: async id => {const key=bounded(id,80);if(!key)throw new Error("Choose a conversation.");const data=await request("/api/conversations?id="+encodeURIComponent(key));return {id:data.conversation?.id||key,messages:Array.isArray(data.messages)?data.messages:[]};},
      listMemories: async () => {const data=await request("/api/memories");return Array.isArray(data.memories)?data.memories:[];},
      listLibrary: async () => {const data=await request("/api/library");return Array.isArray(data.items)?data.items:[];},
      observe: async ({image, sharingActive, previousObservation="", signal}) => {
        if(sharingActive!==true||typeof image!=="string"||!/^data:image\/jpeg;base64,/i.test(image)||image.length>8000000)throw new Error("An explicitly shared live JPEG frame is required.");
        return request("/api/observe",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({image,previousObservation:bounded(previousObservation,1200)}),signal});
      }
    });
  }
  function newConversationId() { return globalThis.crypto?.randomUUID?.() || ("local-" + Date.now().toString(36)); }
  function createSameOriginTransport({ kind, endpoint, origin = location.origin, fetcher = globalThis.fetch.bind(globalThis) } = {}) {
    if (!["diamondchat", "diamondsite"].includes(kind)) throw new Error("Select a supported assistant adapter.");
    const url = sameOriginEndpoint(endpoint || (kind === "diamondchat" ? "/api/chat" : "/api/assistant"), origin);
    return async ({ message, mode, history, conversationId, signal, context }) => {
      const media=normalizeMedia(context);
      if(media.attachmentText && kind==="diamondsite")throw new Error("Document text attachments are not available in this host.");
      const text = bounded(message, kind === "diamondchat" ? 16000 : 20000) || (media.images.length ? "Please analyze the attached media." : media.screenImage ? "Please review the shared screen frame." : media.attachmentText ? "Please review the attached document." : "");
      if (!text) throw new Error("Write a message first.");
      const requested = typeof mode === "string" && /^[a-z][a-z0-9_-]{0,39}$/.test(mode) ? mode : "auto";
      // Deliberate allow-list: no client-supplied identity, access flags, trusted system context or tokens.
      const body = kind === "diamondchat"
        ? { message: text, responseMode: requested, history: cleanHistory(history), conversationId: bounded(conversationId, 80) }
        : { message: text, mode: requested, history: cleanHistory(history) };
      if(media.images.length)body.images=media.images;
      if(media.attachmentText&&kind==="diamondchat")body.attachmentText=media.attachmentText;
      if(media.screenImage||media.screenShareActive||media.screenshotAttached){body.screenImage=media.screenImage;body.screenShareActive=media.screenShareActive;body.screenshotAttached=media.screenshotAttached;body.screenContext=media.screenContext;if(kind==="diamondchat")body.liveScreenMode=media.liveScreenMode;}
      const response = await fetcher(url, { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
      let data = {};
      try { data = await response.json(); } catch {}
      if (!response.ok) throw new Error(bounded(data.error, 400) || "The assistant could not connect.");
      const answer = bounded(data.answer, 32000);
      if (!answer) throw new Error("The assistant returned no answer.");
      return { answer, engineVersion: bounded(data.engineVersion || data.version, 100) };
    };
  }
  class DiamondChatPanel extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this.shadowRoot.innerHTML = `
        <style>
          :host{display:flex;min-height:0;min-width:0;width:100%;height:100%;color:var(--dc-text,#f7efe7);font:14px/1.5 system-ui,sans-serif}
          *{box-sizing:border-box}button,select,textarea{font:inherit;color:inherit}button,select{cursor:pointer}
          .panel{display:grid;grid-template-rows:auto minmax(0,1fr) auto;min-height:0;min-width:0;width:100%;height:100%;overflow:hidden;background:var(--dc-bg,#211b18);border:1px solid var(--dc-border,#8d7351);border-radius:var(--dc-radius,18px)}
          header{display:flex;align-items:center;gap:9px;padding:14px;border-bottom:1px solid var(--dc-border,#8d7351)}
          .logo{display:grid;place-items:center;width:38px;height:38px;flex:0 0 38px;overflow:hidden}.logo img{width:100%;height:100%;object-fit:contain}
          .name{font-weight:680;letter-spacing:.04em}.meta,.hint,.status{font-size:12px;color:var(--dc-muted,#c0b3a3)}
          .spacer{flex:1}.top{display:flex;gap:6px;align-items:center}.top button,.mode,button.send{padding:8px 11px;background:var(--dc-control,#2f2723);border:1px solid var(--dc-border,#8d7351);border-radius:9px}
          .mode{max-width:126px}.messages{padding:14px;overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:12px;min-height:0}
          .message{white-space:pre-wrap;overflow-wrap:anywhere;max-width:92%;padding:10px 12px;background:var(--dc-control,#2f2723);border-radius:13px}.message.user{align-self:flex-end;background:var(--dc-user,#4c3b2c)}.message.assistant{align-self:flex-start}
          footer{padding:12px;border-top:1px solid var(--dc-border,#8d7351)}form{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end}
          textarea{resize:vertical;min-height:44px;max-height:120px;padding:10px;background:var(--dc-control,#2f2723);border:1px solid var(--dc-border,#8d7351);border-radius:12px;width:100%}
          button.send{font-weight:650;color:#fff1d8;background:var(--dc-send,#6b4d2d)}button:disabled,select:disabled{opacity:.65;cursor:default}.status,.hint{min-height:18px;margin:5px 0 0}
          a{font-size:12px;color:var(--dc-link,#f0c98e)}:focus-visible{outline:2px solid #e3bb78;outline-offset:2px}
          @media(max-width:440px){header{padding:9px;gap:5px}.logo{width:30px;height:30px;flex-basis:30px}.top button{padding:6px}.mode{max-width:105px}footer{padding:9px}}
        </style>
        <section class="panel" aria-label="DiamondChat assistant">
          <header><span class="logo"><img alt="" src="${LOGO}"></span><div><div class="name">DIAMOND</div><div class="meta" data-meta>Shared assistant</div></div><span class="spacer"></span>
          <div class="top"><select class="mode" data-mode aria-label="Response mode"></select><button type="button" data-reset aria-label="New chat">New</button></div></header>
          <div class="messages" role="log" aria-live="polite" data-log></div>
          <footer><slot name="tools"></slot><form data-form><textarea data-prompt aria-label="Message DIAMOND" placeholder="Message DIAMOND…" maxlength="16000" rows="1"></textarea><button class="send" type="submit" data-send disabled>Send</button></form>
          <div class="status" role="status" aria-live="polite" data-status></div><div class="hint" data-hint></div><a href="https://diamondchat.pages.dev/" target="_blank" rel="noopener noreferrer">Open full DiamondChat ↗</a></footer>
        </section>`;
      this.nodes = {};
      for (const key of ["meta","mode","reset","log","form","prompt","send","status","hint"]) this.nodes[key] = this.shadowRoot.querySelector("[data-"+key+"]");
      this.catalog = FALLBACK.slice(); this.capabilities=[]; this.history=[]; this.conversationId=newConversationId(); this.epoch=0; this.pending=null;
      this.nodes.form.addEventListener("submit", event=>{event.preventDefault();this.submit();});
      this.nodes.reset.addEventListener("click",()=>this.reset());
      this.nodes.mode.addEventListener("change",()=>{this.nodes.hint.textContent=this.catalog.find(m=>m.id===this.nodes.mode.value)?.description||"";});
      this.renderModes();
      this.reset();
    }
    connectedCallback() { this.refreshRelease(); }
    disconnectedCallback() { this.cancel(); }
    configure({ transport, getCapabilities, getMessageContext, onSettled, onReset, workspaceLabel = "Host workspace", releaseFetcher } = {}) {
      if (typeof transport !== "function") throw new Error("A host transport is required.");
      this.cancel(); this.transport=transport; this.getCapabilities=typeof getCapabilities==="function"?getCapabilities:null;
      this.releaseFetcher=typeof releaseFetcher==="function"?releaseFetcher:null;
      this.getMessageContext=typeof getMessageContext==="function"?getMessageContext:null;
      this.onSettled=typeof onSettled==="function"?onSettled:null;
      this.onReset=typeof onReset==="function"?onReset:null;
      this.workspaceLabel=bounded(workspaceLabel,80)||"Host workspace";
      this.nodes.send.disabled=false;
      this.reset();
      this.refreshRelease();
    }
    async refreshRelease() {
      const epoch=this.epoch;
      try {
        const response=await (this.releaseFetcher || globalThis.fetch.bind(globalThis))(RELEASE_ENDPOINT,{cache:"no-store",credentials:"omit"});
        if (!response.ok) throw new Error("release unavailable");
        const data=await response.json();
        if (epoch!==this.epoch) return;
        this.catalog=normalizeCatalog(data.modes);
        let entitlement=[];
        if (this.getCapabilities) {
          try { const cap=await this.getCapabilities(); if (Array.isArray(cap?.allowedModes)) entitlement=cap.allowedModes.filter(id=>typeof id==="string"); } catch {}
        }
        if (epoch!==this.epoch) return;
        this.capabilities=entitlement;
        this.nodes.meta.textContent=(this.workspaceLabel||"Host workspace")+" · "+(bounded(data.engineVersion,50)||"shared engine");
        this.renderModes();
      } catch {
        if(epoch!==this.epoch)return;
        this.catalog=FALLBACK.slice(); this.capabilities=[]; this.renderModes();
        this.nodes.meta.textContent=(this.workspaceLabel||"Host workspace")+" · release unavailable";
      }
    }
    renderModes() {
      const selected=selectMode(this.nodes.mode.value,this.catalog,this.capabilities);
      this.nodes.mode.replaceChildren();
      for (const mode of this.catalog) {
        const option=document.createElement("option"); option.value=mode.id; option.textContent=mode.label;
        option.disabled=mode.access==="premium"&&!this.capabilities.includes(mode.id);
        if(option.disabled)option.textContent+=" · Premium";
        this.nodes.mode.append(option);
      }
      this.nodes.mode.value=selected; this.nodes.hint.textContent=this.catalog.find(m=>m.id===selected)?.description||"";
    }
    append(role, content) {
      const row=document.createElement("div"); row.className="message "+role;
      row.textContent=content; this.nodes.log.append(row); this.nodes.log.scrollTop=this.nodes.log.scrollHeight;
    }
    cancel(){this.epoch++;this.pending?.abort();this.pending=null;this.nodes.send.disabled=!this.transport;}
    reset(){
      this.cancel();this.history=[];this.conversationId=newConversationId();this.nodes.log.replaceChildren();
      this.nodes.prompt.value="";this.nodes.status.textContent=this.transport?"":"Host assistant is not connected.";
      try{this.onReset?.();}catch{}
      this.append("assistant","How can I help you today?");
    }
    loadConversation({id,messages}={}) {
      this.cancel();this.conversationId=bounded(id,80)||newConversationId();this.history=cleanHistory(messages);
      this.nodes.log.replaceChildren();this.nodes.prompt.value="";this.nodes.status.textContent="";
      const visible=(Array.isArray(messages)?messages:[]).filter(item=>item&&["user","assistant"].includes(item.role)&&typeof item.content==="string").slice(-500);
      for(const item of visible)this.append(item.role,bounded(item.content,32000));
      if(!visible.length)this.append("assistant","How can I help you today?");
    }
    appendObservation(value){const text=bounded(value,500);if(text&&text!=="[NO_UPDATE]")this.append("assistant",text);}
    async submit(){
      if(this.pending||typeof this.transport!=="function") return;
      let message=bounded(this.nodes.prompt.value,16000), appended=false;
      const history=cleanHistory(this.history),mode=selectMode(this.nodes.mode.value,this.catalog,this.capabilities);
      const controller=new AbortController();this.pending=controller;const epoch=this.epoch;
      this.nodes.send.disabled=true;this.nodes.status.textContent="Preparing message…";
      try {
        const context=this.getMessageContext?await this.getMessageContext({signal:controller.signal}):{};
        if(epoch!==this.epoch)return;
        const media=normalizeMedia(context);
        if(!message)message=media.images.length?"Please analyze the attached media.":media.screenImage?"Please review the shared screen frame.":media.attachmentText?"Please review the attached document.":"";
        if(!message){this.nodes.status.textContent="Write a message first.";return;}
        this.nodes.prompt.value="";this.nodes.status.textContent="DIAMOND is thinking…";
        this.append("user",message);this.history.push({role:"user",content:message});appended=true;
        const response=await this.transport({message,mode,history,conversationId:this.conversationId,signal:controller.signal,context});
        if(epoch!==this.epoch)return;
        const answer=bounded(response?.answer,32000);if(!answer)throw new Error("The assistant returned no answer.");
        this.append("assistant",answer); this.history=cleanHistory(this.history.concat({role:"assistant",content:answer}));
        this.nodes.status.textContent="";
        try{this.onSettled?.({ok:true,conversationId:this.conversationId});}catch{}
      } catch(error) {
        if(epoch!==this.epoch)return;
        this.nodes.status.textContent=bounded(error?.message,400)||"The assistant could not connect.";
        // Keep the user's text available for retry without sending it twice as history.
        if(appended)this.history.pop();this.nodes.prompt.value=message;
        try{this.onSettled?.({ok:false,conversationId:this.conversationId});}catch{}
      } finally {
        if(epoch===this.epoch){this.pending=null;this.nodes.send.disabled=!this.transport;}
      }
    }
  }
  if (!customElements.get("diamond-chat-panel")) customElements.define("diamond-chat-panel",DiamondChatPanel);
  globalThis.DiamondChatEmbed=Object.freeze({createSameOriginTransport,createChatWorkspaceAdapter,normalizeMedia,normalizeCatalog,selectMode,cleanHistory});
})();