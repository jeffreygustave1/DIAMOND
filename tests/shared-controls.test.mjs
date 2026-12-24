import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("shared DIAMOND controls expose the same tab and live modes to product surfaces", async () => {
  const script = await readFile(new URL("../diamond-ai-controls.js", import.meta.url), "utf8");
  const headers = await readFile(new URL("../_headers", import.meta.url), "utf8");
  assert.match(script, /diamondchat-original\.gif/);
  assert.match(script, /Share a selected tab/);
  assert.match(script, /Allow live/);
  assert.match(script, /End live/);
  assert.match(script, /sendSelectedTab.*shareBrowserTab/s);
  assert.match(script, /sendLiveScreen.*allowWebsiteVision/s);
  assert.match(headers, /\/diamond-ai-controls\.js[\s\S]*no-store/);
});
