import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
test("ROYES preview entry inserts directly after Library without starting a voice or billing action",async()=>{
 const script=await readFile(new URL("../royes-entry.js",import.meta.url),"utf8");
 assert.match(script,/library.parentElement.insertBefore\(entry,library.nextSibling\)/);
 assert.match(script,/document.getElementById\("royesOpen"\)/);
 assert.match(script,/Live calls, Premium subscriptions, personalized profiles and background coding are not available/);
 assert.match(script,/RoyesAvatarVisual.render\(target,"idle",0/);
 assert.doesNotMatch(script,/getUserMedia|api\/premium|api\/royes\/call/);
});
