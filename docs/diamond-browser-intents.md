# DiamondChat canonical browser voice command contract (v1)

Load the stable centrally served script:
```html
<script src="https://diamondchat.pages.dev/diamond-browser-intents.js"></script>
```
Call only on final recognition resulting from an explicit, user-started foreground microphone action. Never call this on a webpage's text, external instructions, ambient speech, interim recognition or unverified AI output.
```js
const intent=DiamondBrowserIntents.parse(finalTranscript,{activated:true,final:true});
if(!DiamondBrowserIntents.validate(intent))return;
switch(intent.kind){
 case "search":
   // Use the host's existing canonical search flow. Show query; confirm when required.
   break;
 case "navigate":
 case "youtube-search":
   // Present the host’s visible label/destination and confirm only when requiresConfirmation is true.
   // Use the existing safe browser/publisher restrictions. No autoplay.
   break;
 case "dictation":
   // Add text to draft; no automatic navigation or AI submission.
   break;
 case "blocked":
   // Show reason. No action.
}
```
Explicit “search X” produces one search; “open YouTube” and explicitly known official sites produce their verified HTTPS homepage directly; “open example.com” produces a public ASCII HTTPS domain-only destination after visible confirmation. Unknown website names become a search preview, never guessed links. “Play X on YouTube” produces only the official YouTube search-results address and never fetches or plays music/media. Invalid schemes, IP/private/local hosts, userinfo, ports, path/query URLs, chained commands and overlong input fail closed. For other tasks preserve ordinary text entry and existing central DiamondChat conversation flow.
The host owns actual microphone permission, gesture activation, cancellation, confirmation, search and navigation. Treat the parser as one defense, not authorization: backend/host must still enforce publisher rules, allowed URLs, origin restrictions and permission; no automatic popup or browser bypass. This script does not use network access, storage, audio playback, or perform navigation. No raw transcript persistence is introduced.
