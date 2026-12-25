import test from 'node:test';
import assert from 'node:assert/strict';
import '../diamond-royce-call.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(overrides={}){
 const calls=[],recognitions=[],utterances=[],timers=new Map(),states=[];
 const doc=new EventTarget();doc.hidden=false;
 const host=new EventTarget();host.document=doc;host.navigator={language:'en-US',userActivation:{isActive:true}};
 let premium=true,key='verified-subject',ready=true,otherVoiceStops=0,next=0,cancels=0;
 class Recognition{
  constructor(){this.started=false;this.aborted=false;recognitions.push(this)}
  start(){this.started=true;this.onstart?.()}
  abort(){this.aborted=true;this.onend?.()}
  final(text){this.onresult?.({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:true})]})}
  finish(){this.onend?.()}
 }
 class Utterance{constructor(text){this.text=text}}
 const synthesis={speak(u){utterances.push(u);u.onstart?.()},cancel(){cancels++}};
 const sendTurn=(message,{signal})=>new Promise((resolve,reject)=>{calls.push({message,signal,resolve,reject})});
 const controller=DiamondRoyceCall.createController({host,doc,Recognition,synthesis,Utterance,isEligible:()=>premium,getMemberKey:()=>key,canStart:()=>ready,stopOtherVoice:()=>otherVoiceStops++,sendTurn,onState:s=>states.push(s),schedule:(fn,ms)=>{const i=++next;timers.set(i,{fn:()=>{timers.delete(i);fn()},ms});return i},clear:id=>timers.delete(id),...overrides});
 return {controller,calls,recognitions,utterances,doc,host,timers,states,setPremium:v=>{premium=v},setKey:v=>{key=v},setReady:v=>{ready=v},get otherVoiceStops(){return otherVoiceStops},get cancels(){return cancels}};
}
test('ROYES call starts only from direct user gesture, visible verified account and ready conversation',()=>{
 const t=fixture();assert.equal(t.controller.start(),false);assert.equal(t.recognitions.length,0);t.host.navigator.userActivation.isActive=false;assert.equal(t.controller.start({userGesture:true}),false);t.host.navigator.userActivation.isActive=true; t.setPremium(false);assert.equal(t.controller.start({userGesture:true}),false); assert.equal(t.recognitions.length,0);
 t.setPremium(true); t.setKey('');assert.equal(t.controller.start({userGesture:true}),false);t.setKey('owner');t.doc.hidden=true;assert.equal(t.controller.start({userGesture:true}),false);t.doc.hidden=false;
 t.setReady(false);assert.equal(t.controller.start({userGesture:true}),false);t.setReady(true);assert.equal(t.recognitions.length,0);
 assert.equal(t.controller.start({userGesture:true}),true);assert.equal(t.otherVoiceStops,1);assert.equal(t.controller.state().phase,'listening');assert.equal(t.recognitions.length,1);t.controller.end();assert.equal(t.recognitions[0].aborted,true);
});
test('recognized turn auto-sends once to supplied private transport, speaks answer then resumes microphone',async()=>{
 const t=fixture();t.controller.start({userGesture:true});const rec=t.recognitions[0];rec.final('What is my agenda?');rec.finish();rec.finish();
 assert.equal(t.calls.length,1);assert.equal(t.calls[0].message,'What is my agenda?');assert.equal(rec.aborted,true);assert.equal(t.controller.state().phase,'thinking');assert.equal(t.recognitions.length,1);
 t.calls[0].resolve('Let’s make a plan.');await flush();assert.equal(t.utterances[0].text,'Let’s make a plan.');assert.equal(t.controller.state().phase,'speaking');assert.equal(t.recognitions.length,1);
 t.utterances[0].onend();assert.equal(t.controller.state().phase,'listening');assert.equal(t.recognitions.length,2);t.controller.end();assert.equal(t.recognitions[1].aborted,true);assert.equal(t.controller.state().active,false);
});
test('mute aborts recognition and discards unsent partial or final text; unmute captures a new turn',()=>{
 const t=fixture();t.controller.start({userGesture:true});const rec=t.recognitions[0];rec.final('Do not send');const stale=rec.onend;t.controller.toggleMute();assert.equal(rec.aborted,true);stale();assert.equal(t.calls.length,0);assert.equal(t.controller.state().phase,'muted');assert.equal(t.controller.state().muted,true);
 t.controller.toggleMute();assert.equal(t.recognitions.length,2);assert.equal(t.controller.state().phase,'listening');t.controller.end();
});
test('speaker off is spoken playback only; it cancels playback and does not send another transcript',async()=>{
 const t=fixture();t.controller.start({userGesture:true});t.recognitions[0].final('Hello');t.recognitions[0].finish();t.calls[0].resolve('Welcome');await flush();const stale=t.utterances[0].onend;
 assert.equal(t.controller.state().speaker,true);t.controller.toggleSpeaker();assert.equal(t.controller.state().speaker,false);assert.equal(t.cancels,1);assert.equal(t.recognitions.length,2);stale();assert.equal(t.recognitions.length,2);
 t.recognitions[1].final('Next');t.recognitions[1].finish();t.calls[1].resolve('Written only');await flush();assert.equal(t.utterances.length,1);assert.equal(t.recognitions.length,3);t.controller.end();
});
test('hang up cancels an in-flight request, ignores late response and releases resources',async()=>{
 const t=fixture();t.controller.start({userGesture:true});t.recognitions[0].final('Hello');t.recognitions[0].finish();t.controller.end();assert.equal(t.calls[0].signal.aborted,true);assert.equal(t.timers.size,0);t.calls[0].resolve('Too late');await flush();assert.equal(t.utterances.length,0);assert.equal(t.recognitions.length,1);
});
test('hang up while speaking and hidden/pagehide stop microphone or playback without restart',async()=>{
 const t=fixture();t.controller.start({userGesture:true});t.recognitions[0].final('Hi');t.recognitions[0].finish();t.calls[0].resolve('Hello');await flush();const stale=t.utterances[0].onend;t.doc.hidden=true;t.doc.dispatchEvent(new Event('visibilitychange'));assert.equal(t.controller.state().active,false);assert.equal(t.cancels,1);stale();assert.equal(t.recognitions.length,1);
 t.doc.hidden=false;t.controller.start({userGesture:true});t.host.dispatchEvent(new Event('pagehide'));assert.equal(t.recognitions[1].aborted,true);assert.equal(t.controller.state().active,false);
});
test('verified member change and entitlement loss stop call immediately, stale events ignored',()=>{
 const t=fixture();t.controller.start({userGesture:true});const stale=t.recognitions[0].onresult;t.setKey('different-owner');t.controller.sync();assert.equal(t.controller.state().active,false);assert.equal(t.recognitions[0].aborted,true);stale({results:[]});assert.equal(t.calls.length,0);
 t.controller.start({userGesture:true});t.setPremium(false);t.controller.sync();assert.equal(t.controller.state().active,false);assert.equal(t.recognitions[1].aborted,true);
});
test('no-speech, permission denial and oversized/partial speech never send',()=>{
 const t=fixture();t.controller.start({userGesture:true});t.recognitions[0].onerror({error:'no-speech'});assert.equal(t.controller.state().phase,'paused');assert.equal(t.calls.length,0);t.controller.resume();t.recognitions[1].final('x'.repeat(4001));t.recognitions[1].finish();assert.equal(t.controller.state().phase,'paused');assert.equal(t.calls.length,0);t.controller.resume();t.recognitions[2].onerror({error:'not-allowed'});assert.equal(t.controller.state().active,false);assert.equal(t.calls.length,0);
});
test('listening and entire call have bounded deadlines and never send interrupted text',()=>{
 const t=fixture();t.controller.start({userGesture:true});t.recognitions[0].final('Not completed');const listen=[...t.timers.values()].find(x=>x.ms===45000);listen.fn();assert.equal(t.controller.state().phase,'paused');assert.equal(t.calls.length,0);t.controller.resume();const limit=[...t.timers.values()].find(x=>x.ms===5*60*60*1000);limit.fn();assert.equal(t.controller.state().active,false);assert.equal(t.recognitions[1].aborted,true);
});
test('a browser without real recognition and TTS fails closed',()=>{
 const t=fixture({Recognition:undefined,synthesis:null,Utterance:undefined});assert.equal(t.controller.state().supported,false);assert.equal(t.controller.start({userGesture:true}),false);assert.equal(t.recognitions.length,0);
});

test("Interrupt cancels current TTS before listening again, preserves speaker, ignores stale speech finish",async()=>{
 const t=fixture();t.controller.start({userGesture:true});t.recognitions[0].final("First");t.recognitions[0].finish();t.calls[0].resolve("Reply one");await flush();
 const stale=t.utterances[0].onend;assert.equal(t.recognitions.length,1);assert.equal(t.controller.interrupt(),true);
 assert.equal(t.cancels,1);assert.equal(t.controller.state().speaker,true);assert.equal(t.recognitions.length,2);stale();assert.equal(t.recognitions.length,2);
 t.recognitions[1].final("Follow-up");t.recognitions[1].finish();t.calls[1].resolve("Reply two");await flush();assert.equal(t.utterances[1].text,"Reply two");
 t.controller.toggleMute();assert.equal(t.controller.interrupt(),false);assert.equal(t.controller.state().phase,"muted");assert.equal(t.recognitions.length,2);t.controller.end();
});

test("ongoing calls can exceed two hours but end at five hours; after hangup a new call can start",()=>{
 const t=fixture();t.controller.start({userGesture:true});const limit=[...t.timers.values()].find(x=>x.ms===5*60*60*1000);assert.ok(limit);assert.ok(![...t.timers.values()].some(x=>x.ms===15*60*1000));
 t.controller.end();assert.equal(t.timers.size,0);assert.equal(t.controller.start({userGesture:true}),true);assert.equal(t.recognitions.length,2);t.controller.end();
});
test("periodic authenticated check ends a revoked call even while muted; reconnect starts fresh",async()=>{
 let allowed=true,checks=0;const t=fixture({verifySession:async()=>{checks++;return allowed}});
 t.controller.start({userGesture:true});t.controller.toggleMute();let verify=[...t.timers.values()].find(x=>x.ms===5*60*1000);verify.fn();await flush();
 assert.equal(checks,1);assert.equal(t.controller.state().active,true);assert.equal(t.controller.state().muted,true);
 allowed=false;verify=[...t.timers.values()].find(x=>x.ms===5*60*1000);verify.fn();await flush();
 assert.equal(t.controller.state().active,false);assert.match(t.controller.state().note,/Premium session ended/);
 allowed=true;assert.equal(t.controller.start({userGesture:true}),false);t.setKey("");t.controller.sync();t.setKey("verified-subject");t.controller.sync();assert.equal(t.controller.start({userGesture:true}),true);t.controller.end();
});
test("verification network failure or hung check ends safely; hangup cancels verification and stale result cannot affect new call",async()=>{
 const checks=[];const t=fixture({verifySession:({signal})=>new Promise(resolve=>checks.push({signal,resolve}))});
 t.controller.start({userGesture:true});let verify=[...t.timers.values()].find(x=>x.ms===5*60*1000);verify.fn();assert.equal(checks.length,1);
 t.controller.end();assert.equal(checks[0].signal.aborted,true);t.controller.start({userGesture:true});checks[0].resolve(false);await flush();assert.equal(t.controller.state().active,true);
 verify=[...t.timers.values()].find(x=>x.ms===5*60*1000);verify.fn();const deadline=[...t.timers.values()].find(x=>x.ms===10000);deadline.fn();assert.equal(checks[1].signal.aborted,true);assert.equal(t.controller.state().active,false);assert.match(t.controller.state().note,/timed out/);
 const b=fixture({verifySession:async()=>{throw Error("offline")}});b.controller.start({userGesture:true});[...b.timers.values()].find(x=>x.ms===5*60*1000).fn();await flush();assert.equal(b.controller.state().active,false);assert.match(b.controller.state().note,/reconnect/);
});
