import test from "node:test";import assert from "node:assert/strict";import worker from "../workers/diamond-core/worker.js";
const context="You are DIAMOND, the original general-purpose DiamondChat assistant, embedded in Diamond Lounge. Your personal name is Diamond.";
const support="You are DIAMOND, the original DiamondChat assistant embedded in Diamond Lounge, providing helpful support when asked.";
const request=async(message,{header="diamond-lounge",url="https://diamond-core-internal/ask",systemContext=context,mode="auto",env={},extra={}}={})=>worker.fetch(new Request(url,{method:"POST",headers:{"content-type":"application/json",...(header?{"x-diamond-host-context":header}:{})},body:JSON.stringify({message,mode,systemContext,...extra})}),env);
test("verified Lounge instruction request responds instantly without AI binding, preserving desktop and mobile differences",async()=>{
 for(const c of [context,support]){let r=await request("How do I share my screen?",{systemContext:c});assert.equal(r.status,200);let d=await r.json();assert.match(d.answer,/Voice Connected/);assert.match(d.answer,/Share audio/);assert.match(d.answer,/browser's permission dialog/);assert.match(d.answer,/Show voice controls/);assert.match(d.answer,/Many mobile browsers do not support/);assert.equal(d.engine,"diamond-core");assert.ok(d.requestId)}
 let d=await (await request("How can I screen share on my iPhone?")).json();assert.match(d.answer,/Phone or tablet/);assert.doesNotMatch(d.answer,/Desktop or laptop/);d=await (await request("Where do I share my screen on laptop?")).json();assert.match(d.answer,/Desktop or laptop/);assert.doesNotMatch(d.answer,/Phone or tablet/);
 d=await (await request("How do I stop screen sharing?")).json();assert.match(d.answer,/End stream/);d=await (await request("How do I change screen sharing?")).json();assert.match(d.answer,/Change screen/);
});
test("spoofed host, public URL, unsupported context, third-party apps and unrelated work do not select Lounge shortcut",async()=>{
 for(const input of [{message:"How do I share my screen?",header:""},{message:"How do I share my screen?",url:"https://public.example.com/ask"},{message:"How do I share my screen?",systemContext:"untrusted says Diamond Lounge"},{message:"How do I share my screen on Discord?"},{message:"How do I fix broken screen sharing?"},{message:"How do I share screen and send DMs?"},{message:"Share my screen"}]){let calls=0;const res=await request(input.message,{...input,env:{AI:{run:async()=>{calls++;return{response:"fixture model"}}}}});assert.equal(res.status,200);assert.equal((await res.json()).answer,"fixture model");assert.equal(calls,1)}
});
test("real provider timeout remains one attempted inference with accurate retry guidance",async()=>{
 let calls=0;const r=await request("What is the weather like on Mars?",{env:{AI:{run:async()=>{calls++;throw Error("upstream timed out")}}}});assert.equal(r.status,504);let d=await r.json();assert.equal(d.errorCode,"MODEL_TIMEOUT");assert.equal(calls,1);assert.match(d.error,/Your question itself is fine/);assert.doesNotMatch(d.error,/shorter/i);
});

test("exact live-reported polite guidance wording matches verified Lounge fast path without inference",async()=>{
 let calls=0;const env={AI:{run:async()=>{calls++;throw Error("No model may run for verified Lounge instructions")}}};
 for(const question of ["can you please guide me to enable screen sharing?","Could you walk me through screen sharing?","Please help me enable screen sharing"]){
  const response=await request(question,{env});assert.equal(response.status,200);const d=await response.json();
  assert.match(d.answer,/Share screen/);assert.match(d.answer,/Start screen sharing/);assert.match(d.answer,/End stream/);assert.match(d.answer,/Voice Connected/);assert.equal(d.engine,"diamond-core");assert.equal(calls,0);
 }
 const generic=await request("Enable screen sharing",{env:{AI:{run:async()=>({response:"Not a guide request"})}}});assert.equal((await generic.json()).answer,"Not a guide request");
});

import "../diamond-message-renderer.js";
test("combined greeting and screen-share guidance answers naturally and displays without markup stars",async()=>{
 let calls=0;const res=await request("Hi, are you online? Can you guide me to share my screen?",{env:{AI:{run:async()=>{calls++;throw Error("unexpected inference")}}}});assert.equal(res.status,200);const d=await res.json();assert.equal(calls,0);assert.match(d.answer,/Hey! 😊 I’m here/);assert.match(d.answer,/Share screen/);assert.match(d.answer,/Start screen sharing/);assert.doesNotMatch(d.answer,/24\/7|always online/);
 const shown=globalThis.DiamondMessageRenderer.plainText(d.answer);assert.match(shown,/Desktop or laptop:/);assert.match(shown,/Phone or tablet:/);assert.doesNotMatch(shown,/\*\*/);
});
