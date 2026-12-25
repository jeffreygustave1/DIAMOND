import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("shared DIAMOND controls expose the same tab and live modes to product surfaces", async () => {
  const script = await readFile(new URL("../diamond-ai-controls.js", import.meta.url), "utf8");
  const headers = await readFile(new URL("../_headers", import.meta.url), "utf8");
  assert.match(script, /diamondchat-original\.gif/);
  assert.match(script, /Share a selected tab/);
  assert.match(script, /Allow live/i);
  assert.match(script, /End live/i);
  assert.match(script, /sendSelectedTab.*shareBrowserTab/s);
  assert.match(script, /sendLiveScreen.*allowWebsiteVision/s);
  assert.match(headers, /\/diamond-ai-controls\.js\s+Cache-Control: (?:no-store|public, no-cache, must-revalidate)(?:\r?\n|$)/);
});

test("both control surfaces receive central mode copy and release updates", async () => {
  const script = await readFile(new URL("../diamond-ai-controls.js", import.meta.url), "utf8");
  assert.match(script, /https:\/\/diamondchat\.pages\.dev\/api\/version/);
  assert.match(script, /#modeMenu \[data-mode\], #aiModeMenu \[data-ai-mode\]/);
  assert.match(script, /cache: "no-store", credentials: "omit"/);
  assert.match(script, /diamondchat:release/);
});
