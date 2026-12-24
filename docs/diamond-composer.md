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
