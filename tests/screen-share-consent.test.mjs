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
  assert.match(html, /navigator\.mediaDevices\.getDisplayMedia\(\{video:\{frameRate:\{ideal:8,max:12\},displaySurface:"browser"\},audio:false,preferCurrentTab:!live,selfBrowserSurface:live\?"exclude":"include",surfaceSwitching:"exclude"\}\)/);
  assert.match(html, /live:"sendLiveScreen"/);
  assert.match(html, /preferCurrentTab:true,selfBrowserSurface:"include"/); // selected screenshot chooser unchanged
  assert.match(menu,/Allow Live/);assert.match(menu,/Diamond analyzes changing screen content until you stop sharing/);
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

function liveHarness({surface="browser",deny=false,defer=false}={}){
 let chooser=0,observations=0,stopped=0,intervals=0,resolveChooser,opts;const state=[],status={textContent:""},button={setAttribute(){},innerHTML:""};
 const track={getSettings:()=>({displaySurface:surface}),addEventListener(name,fn){this.ended=fn},stop(){stopped++}};
 const stream={getVideoTracks:()=>[track],getTracks:()=>[track]};
 const navigator={mediaDevices:{getDisplayMedia(o){chooser++;opts=o;if(deny)return Promise.reject(Object.assign(Error("denied"),{name:"NotAllowedError"}));if(defer)return new Promise(r=>resolveChooser=r);return Promise.resolve(stream)}}};
 const html=readFile(new URL("../index.html",import.meta.url),"utf8");
 const make=async()=>{const h=await html,source=h.slice(h.indexOf("function stopScreenShare()"),h.indexOf("async function captureScreenFrame()"));
 const fn=new Function("navigator","$","window","observeLiveFrame","setInterval","clearInterval","confirm",`let screenShareStream=null,screenShareStarting=false,screenShareEpoch=0,liveScreenMode=false,liveScreenTimer=null,liveObservationController=null,previousScreenObservation="",lastObservedScreenFrame="",lastScreenPixels=null;${source};return {start:startScreenShare,stop:stopScreenShare};`);
 return fn(navigator,id=>id==="status"?status:button,{diamondComposerWorkspace:{setScreenState:s=>state.push(s)}},()=>observations++,()=>{intervals++;return 1},()=>{},()=>{throw Error("Redundant app confirmation")})};
 return {make,status,state,track,get choices(){return chooser},get stopped(){return stopped},get observations(){return observations},get intervals(){return intervals},get opts(){return opts},resolve(){resolveChooser(stream)}};
}
test("one explicit Allow Live click invokes browser chooser without redundant app confirm; tracks stop",async()=>{
 const f=liveHarness(),app=await f.make();await app.start("live");assert.equal(f.choices,1);assert.equal(f.opts.audio,false);assert.equal(f.opts.selfBrowserSurface,"exclude");assert.equal(f.opts.video.displaySurface,"browser");assert.equal(f.observations,1);assert.deepEqual(f.state.at(-1),{active:true,live:true});f.track.ended();assert.equal(f.stopped,1);assert.deepEqual(f.state.at(-1),{active:false,live:false});
 const selected=liveHarness(),other=await selected.make();await other.start("selected");assert.equal(selected.choices,1);assert.equal(selected.opts.selfBrowserSurface,"include");assert.equal(selected.observations,0);assert.equal(selected.intervals,0);
});
test("browser permission refusal, wrong surface and cancelled pending chooser never start live inference",async()=>{
 const denied=liveHarness({deny:true}),d=await denied.make();await d.start("live");assert.equal(denied.choices,1);assert.equal(denied.observations,0);assert.match(denied.status.textContent,/was not allowed/);
 const wrong=liveHarness({surface:"monitor"}),w=await wrong.make();await w.start("live");assert.equal(wrong.stopped,1);assert.equal(wrong.observations,0);
 const pending=liveHarness({defer:true}),p=await pending.make();const first=p.start("live");await p.start("live");assert.equal(pending.choices,1);p.stop();pending.resolve();await first;assert.equal(pending.stopped,1);assert.equal(pending.observations,0);assert.deepEqual(pending.state.at(-1),{active:false,live:false});
});
test("stop invalidates in-flight observations and removes raw frames while inactive",async()=>{const h=await readFile(new URL("../index.html",import.meta.url),"utf8");assert.match(h,/const stillGranted=\(\)=>liveScreenMode&&screenShareStream===grant&&screenShareEpoch===epoch/);assert.match(h,/hasMeaningfulFrameChange\(image,stillGranted\)\|\|!stillGranted\(\)/);assert.match(h,/previousScreenObservation="";lastObservedScreenFrame="";lastScreenPixels=null/);});
