# Canonical embedded DiamondChat UI (staged proof)

Load `https://diamondchat.pages.dev/diamondchat-embed.js` as a classic script after this branch is reviewed and published. Mount `<diamond-chat-panel>` in the host's existing wrapper. The component owns the shared chat markup, local styles, labels, rendering, mode selection, message send/response lifecycle, and latest version refresh. Host wrappers keep their own positioning/theme and may slot product-specific controls.

```html
<script src="https://diamondchat.pages.dev/diamondchat-embed.js" defer></script>
<diamond-chat-panel id="assistant"><div slot="tools"><!-- host-specific controls --></div></diamond-chat-panel>
<script>
document.addEventListener("DOMContentLoaded",()=>{
  document.getElementById("assistant").configure({
    workspaceLabel:"DiamondSite guest workspace",
    transport:DiamondChatEmbed.createSameOriginTransport({kind:"diamondsite"})
  });
});
</script>
```

The DiamondChat adapter uses same-origin `/api/chat` (initialize its existing account/session first); the DiamondSite adapter uses same-origin `/api/assistant`. The shared script is public, no-store UI code. It does not relay private cookies, auth tokens, or premium assertions to another origin. Both endpoints must independently authorize every message; authenticated server-side entitlement checks are required before premium activation. The public mode catalog is NOT evidence of entitlement. The optional `getCapabilities` callback can display an authenticated host's allowed modes, but never grants backend authorization. When host identity changes, call `panel.reset()` and reconfigure to discard local draft/history and in-flight requests.

The preview demo uses a prominently labeled mock transport solely to test UI. It does not contact a model, create accounts, charge, write to D1, or claim active premium. Existing screen share, attachments, conversations, accounts, ROYES voice/tasks, and Lounge controls are not replaced by this proof. Production adapters need specialist slot integrations, same-origin authorization/identity flow, accessibility and mobile regression tests before replacing either current panel. For the Bot website widget or Lounge, add a host adapter with equivalent server-side security. Site wrappers and unrelated product branding stay local. Once integrated, component changes ship with one central DiamondChat deployment.
