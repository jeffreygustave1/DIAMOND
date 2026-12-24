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

## Non-breaking host adapter hooks (staged)

- Existing user-initiated image chooser and screen capture stay in the host tools slot. Provide `getMessageContext` to return `attachmentsConfirmed`, `attachmentText`, `images`, `screenShareActive`, `screenshotAttached`, `screenImage`, `screenContext`, and `liveScreenMode` only when relevant. The adapter validates format/size, strips unapproved media, and sends only the existing server contract. It never starts a screen capture. After successful send use `onSettled` to clear only the consumed attachment; on reset stop sharing and clear drafts through `onReset`.
- DiamondChat's `createChatWorkspaceAdapter` exposes explicit same-origin session check/creation, conversation listing/opening, memory and library reads, and previously approved live screen observation. No DB read is triggered when installing the component. Host account controls choose when to call these functions; on account change reset the panel and clear captured streams. `panel.loadConversation({id,messages})` restores an authorized server response; `panel.appendObservation(text)` renders host-approved live notes separately without adding them to chat history.
- DiamondSite retains its own browser search context and user-selected browser capture controls; text-document attachments are not supported by its current server API. It cannot prove DiamondChat member status using its guest session. Keep guest mode until first-party identity/entitlement integration is verified.
- Lounge retains member/volume/channel commands, its own voice and screen controls, and its scoped support-worker adapter. The central component should replace only conversational UI after local command routing and permissions are tested.
- DiamondBot's website widget retains website owner context, visitors, rate limits, moderation and message persistence. Its public support endpoint needs its own scoped adapter (never a speculative DiamondChat member claim); keep support widget distinct from the full workspace.
- ROYES premium, voice and coding require its authenticated entitlement/voice/task APIs after approval. Do not move any of these actions into an untrusted public browser adapter or route around the entitlement gate.
