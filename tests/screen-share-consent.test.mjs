import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("screen sharing requires an explicit user-activated getDisplayMedia call", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const menu = await readFile(new URL("../diamond-composer.js",import.meta.url),"utf8");
  assert.match(html,/selected:"sendSelectedTab"/);assert.match(html,/live:"sendLiveScreen"/);assert.match(html,/stopScreen:"diamondStopScreen"/);
  assert.match(menu,/onScreenShare\("selected"\)/);assert.match(menu,/onScreenShare\("live"\)/);
  assert.match(html, /id="plusScreen" aria-pressed="false"/);
  assert.match(html, /async function startScreenShare\(mode="selected"\)/);
  assert.match(html, /navigator\.mediaDevices\.getDisplayMedia\(\{video:\{frameRate:\{ideal:8,max:12\},displaySurface:"browser"\},audio:false,preferCurrentTab:true,selfBrowserSurface:"include",surfaceSwitching:"exclude"\}\)/);
  assert.match(html, /live:"sendLiveScreen"/);
  assert.match(html, /preferCurrentTab:true,selfBrowserSurface:"include"/);
  assert.match(html, /surface!=="browser"/);
  assert.match(menu, /if\(screen.active\)onStopScreenShare\(\)/);
  assert.match(html, /Screen sharing was not allowed\. Nothing was captured\./);
});

test("screen sharing sends one captured frame only with explicit active state", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /async function captureScreenFrame\(\)/);
  assert.match(html, /screenShareActive:!!screenImage,liveScreenMode:!!screenImage&&liveScreenMode/);
  assert.match(html, /Current frame from the actively shared live browser tab; this is not an uploaded screenshot\./);
  assert.match(html, /filter\(item=>!\(item\.role==="assistant"&&\(item\.liveObservation/);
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
