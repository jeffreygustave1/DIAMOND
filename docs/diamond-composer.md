# Canonical Diamond composer
   
Load in the host, once:
```html
<link rel="stylesheet" href="https://diamondchat.pages.dev/diamond-composer.css">
<script src="https://diamondchat.pages.dev/diamond-voice-composer.js"></script>
<script src="https://diamondchat.pages.dev/diamond-composer.js"></script>
```
Mount a host-owned empty options slot and existing draft; host retains plus/file attachment rules and transport. There is no Send button; keyboard Enter submits; Shift+Enter inserts newline; IME composition is ignored.
```js
const composer=DiamondComposer.mount({
 container:document.getElementById("diamondOptions"),
 draft:document.getElementById("draft"),
 idPrefix:"myHost", // unique within document
 status:document.getElementById("status"), // optional aria-live target
 onSend:()=>submitYourHostDraft(), canSend:()=>!busy,
 isMember:()=>serverVerifiedMember===true,
 onMode:mode=>{ activeMode=mode; },
 allowModes:true, allowVoice:true, allowScreen:true,
 onScreenShare:mode=>hostStartCapture(mode==="live"), onStopScreenShare:hostStopCapture,
 stopWake:hostStopWake
});
```
Call composer.refreshAccess() after verified identity change; server independently authorizes actual request modes. Do not treat public embed visitors as members based on browser storage. Optional allowModes/allowVoice/allowScreen false omit unsupported controls (Support variants should omit personal modes and screen). Server voice notes remain hidden until a separate approved service is enabled. Host calls composer.setScreenState({active,live}) after actual permission/capture state changes; mount never requests mic or screen on its own. For spoken replies capture composer.captureReply() before sending and call composer.speakReply(answer,token) only for matching current reply. composer.reset() stops voice and clears menu on workspace/conversation change. Host status and draft text not automatically transmitted; onSend called only by explicit keyboard submit. For old canonical IDs use ids mapping and optional render(container,{ids}) before host captures DOM. Both use stable no-store hosted source; do not vendor/copy or hardcode version-pinned code; version 1 API stays compatible and future shared improvements propagate automatically. No cross-origin credentials, attachment upload, native call, or premium activation in this module.

   
## Ordinary product message composers (not AI)
For a product chat, retain its existing attachment + on the left and editor in the center, and mount the animated product Diamond options at the right. No AI capabilities are implied. Examples: Emoji, Stickers, GIF, Gifts are host action IDs only, not implementations or automatic purchases.
```js
const controls=DiamondComposer.mount({
 container:document.getElementById("messageOptions"),
 draft:document.getElementById("messageEditor"),
 idPrefix:"loungeChat",variant:"host-actions",
 brandLogo:"/diamond.gif", // actual official same-origin product animation
 menuLabel:"Open message options",
 actions:[{id:"emoji",label:"Emoji"},{id:"stickers",label:"Stickers"},{id:"gif",label:"GIF"},{id:"gifts",label:"Gifts"}],
 isActionAllowed:id=>hostCanUse(id)===true,
 onAction:id=>openExistingHostPicker(id),
 keyboardSend:false // host already owns keyboard-to-send, no duplicate handler
});
```
If this is a new composer and host does not have keyboard logic, omit keyboardSend:false and provide onSend and canSend. The component disables unavailable entries; call refreshActions() after permissions change. It never creates an emoji/sticker/GIF/gift service, invokes payment, sends a message, or grants entitlement on selection; the host callback opens its existing UI and enforces actual permissions server-side. Labels and descriptions are inserted as text, action identifiers are validated, and unapproved brand URLs fail safely to the canonical logo; use a genuine same-origin HTTPS GIF/brand endpoint or supported DIAMOND origin. Product art is contained in its own slot; Chat's optical crop does not apply. Do not mount this component on search bars, checkout fields, or unrelated form inputs. Only real message composers use this standard.

   
## Host-specific assistant tools (opt-in only)
An assistant surface may add its already implemented, local features inside the same canonical Diamond menu, without duplicating a toolbar:
```js
const composer=DiamondComposer.mount({
 container, draft, idPrefix:"loungeAi", onSend:sendExistingAssistant,
 allowVoice:true, allowModes:false, allowScreen:false,
 hostActions:[{id:"user-studio",label:"User Studio"},{id:"voice-studio",label:"Voice Studio"},{id:"ai-settings",label:"AI Settings"}],
 isActionAllowed:id=>hostPermissionCheck(id)===true,
 onAction:id=>openExistingHostOption(id)
});
```
AI host actions require an explicit permission callback returning true and an actual handler, even if a label appears in the menu. Recheck eligibility at activation; disabled actions never call the host. Labels do not provision, perform purchases, or create audio/music services. Existing voice/shop/studio controls retain their own policy and user approvals. Unrelated DiamondChat/Site/Support consumers receive no extra host actions. Ordinary product `variant:"host-actions"` continues to use its independent `actions` array (not `hostActions`).

   
## Current-page Live context versus screen pixels
A browser-style host may opt into `allowLive:true,liveContext:true` independently of `allowScreen` when it actually has a safe same-origin content representation. The canonical menu distinguishes Allow Live ("Current page content only · no screen capture. Context is included only when you ask.") from Share a selected tab (native browser picker). `onScreenShare("live")` starts only the host's explicit current-page context mode; `onScreenShare("selected")` still invokes native browser/OS capture permission if supported. The host must implement bounded visible content/state extraction, exclude the assistant UI, credentials, form inputs, private/hidden/cross-origin content, and provide no pixels or unverified content. No background transmission. Attach context only to the next explicit ask while mode active, and clear on stop or navigation as appropriate. Call `setScreenState({active:true,live:true})` only after real host activation and `setScreenState({active:false,live:false})` after stop. This module itself does not read webpages, capture screens, or bypass permissions. Existing standalone DiamondChat and other actual screen-sharing hosts leave `liveContext:false` (default), where Allow Live still invokes the native picker. External text-only Support does not enable either capability.

   
## Shared left + for actual host attachments
A host with real attachment/capture actions can mount the matching left control without copying a toolbar. Place its empty slot before the editor. The right Diamond options mount remains independent.
```js
const plus=DiamondComposer.mountPlus({
 container:document.getElementById("attachmentOptions"),
 idPrefix:"lounge-ai-attach",
 actions:[{id:"media",label:"Choose image or video"},{id:"camera-studio",label:"Open camera studio"}],
 isActionAllowed:id=>hostPermissionCheck(id)===true,
 onAction:id=>openExistingAttachmentPicker(id),
 status:document.getElementById("status")
});
```
Only supplied, valid actions appear; a real callback and explicit permission are required, rechecked at selection. The host owns the native picker, preview and any subsequent send or camera permission. No fake generic document, media upload, capture or paid service is added. Empty slots with no supported actions are hidden. Existing host attachments may keep their current UI; this helper is for consistent centrally hosted appearance and interaction.

Hosts with actual native support for tab/window/entire-screen selection may supply `selectedLabel` and `selectedDescription` as bounded plain text. These change only selected-picker copy, never permission or the separate Live context behavior. Warn that whole screens may contain private information and clearly state the host’s actual capture/send policy.
