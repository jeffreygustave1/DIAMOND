import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("screen sharing requires an explicit user-activated getDisplayMedia call", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const menu = html.match(/<div class="send-menu" id="sendMenu" hidden>([\s\S]*?)<\/div>/);
  assert.ok(menu);
  assert.equal([...menu[1].matchAll(/<button\b/g)].length, 2);
  assert.match(html, /id="plusScreen" aria-pressed="false"/);
  assert.match(html, /async function startScreenShare\(mode="selected"\)/);
  assert.match(html, /navigator\.mediaDevices\.getDisplayMedia\(\{video:\{frameRate:\{ideal:8,max:12\},displaySurface:"browser"\},audio:false,preferCurrentTab:true,selfBrowserSurface:"include",surfaceSwitching:"include"\}\)/);
  assert.match(html, /id="sendLiveScreen"/);
  assert.match(html, /preferCurrentTab:true,selfBrowserSurface:"include"/);
  assert.match(html, /surface!=="browser"/);
  assert.match(html, /if\(liveScreenMode\)\{stopScreenShare\(\);return\}/);
  assert.match(html, /Screen sharing was not allowed\. Nothing was captured\./);
});

test("screen sharing sends one captured frame only with explicit active state", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /async function captureScreenFrame\(\)/);
  assert.match(html, /screenShareActive:!!screenImage,screenImage/);
  assert.match(html, /One user-authorized screen frame captured at send time\./);
  assert.match(html, /async function observeLiveFrame\(\)/);
  assert.match(html, /fetch\("\/api\/observe"/);
  assert.match(html, /setInterval\(observeLiveFrame,10000\)/);
  assert.match(html, /image===lastObservedScreenFrame/);
  assert.match(html, /One frame is sent only when you send a message/);
});

test("screen sharing stops when the user toggles it off or browser permission ends", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /function stopScreenShare\(\)/);
  assert.match(html, /track\.addEventListener\("ended",\(\)=>\{if\(screenShareStream===stream\)stopScreenShare\(\)\}/);
  assert.match(html, /if\(screenShareStream\)\{stopScreenShare\(\);return\}/);
});

test("the chat request never claims screen access without a captured frame", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /screenShareActive:!!screenImage/);
  assert.match(html, /if\(!screenImage\)\{stopScreenShare\(\)/);
});
