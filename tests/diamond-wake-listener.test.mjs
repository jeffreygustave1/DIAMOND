import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
await import("../diamond-wake-listener.js");
const {mount,parseWake}=globalThis.DiamondWakeListener;
function fixture({supported=true,consent=true,installed=true}={}){
 let member=false,click,visibility,signins=0,installs=0,flashes=0,clears=0,created=0,recorder,aborted=0,drafts=[],scheduled,attrs={};const status={textContent:""};
 const button={addEventListener(_event,fn){click=fn},setAttribute(k,v){attrs[k]=v},classList:{add(){},remove(){}}};
 const doc={hidden:false,addEventListener(_event,fn){visibility=fn}};
 class Recognition{constructor(){created++;recorder=this}start(){this.onstart()}abort(){aborted++}}
 const w=mount({button,status,isMember:()=>member,isInstalled:()=>installed,install:note=>{installs++;note("Add DIAMOND as an app")},onFlash:()=>flashes++,clearFlash:()=>clears++,onSignIn:()=>signins++,onDraft:x=>drafts.push(x),doc,Recognition:supported?Recognition:null,confirm:()=>consent,schedule:fn=>{scheduled=fn;return 1},cancel:()=>{scheduled=null}});
 return {w,attrs,status,drafts,click:()=>click(),get installs(){return installs},get flashes(){return flashes},get clears(){return clears},get signins(){return signins},get created(){return created},get aborted(){return aborted},get recorder(){return recorder},member(value){member=value;w.sync()},hidden(){doc.hidden=true;visibility()},expire(){scheduled?.()},result(text){recorder.onresult({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:true})]})}};
}
test("guest never constructs speech recognizer; consent refusal and unsupported browser do not start",()=>{
 const a=fixture();a.click();assert.equal(a.signins,1);assert.equal(a.created,0);
 const b=fixture({consent:false});b.member(true);b.click();assert.equal(b.created,0);
 const c=fixture({supported:false});c.member(true);c.click();assert.equal(c.created,0);assert.match(c.status.textContent,/unavailable/);
});
test("wake prefix is anchored and command is handed to draft before stopping",()=>{
 assert.equal(parseWake("I saw Diamond"),null);assert.equal(parseWake("diamondback"),null);
 const a=fixture();a.member(true);a.click();assert.equal(a.attrs["aria-pressed"],"true");
 a.result("I saw Diamond");assert.equal(a.drafts.length,0);
 a.result("Okay Diamond, hello there");assert.deepEqual(a.drafts,["hello there"]);assert.equal(a.w.active,false);assert.equal(a.aborted,1);
});
test("exact wake grants a bounded next-command window; other ambient phrases ignored",()=>{
 const a=fixture();a.member(true);a.click();a.result("Hey Diamond");assert.match(a.status.textContent,/command/);a.expire();a.result("Ambient speech");assert.equal(a.drafts.length,0);
 a.result("Diamond");a.result("What's the weather?");assert.deepEqual(a.drafts,["What's the weather?"]);
});
test("second tap, hidden page, error, end and membership loss stop recognition",()=>{
 const a=fixture();a.member(true);a.click();a.click();assert.equal(a.w.active,false);
 a.click();a.member(false);assert.equal(a.w.active,false);a.member(true);a.click();a.hidden();assert.equal(a.w.active,false);
 const b=fixture();b.member(true);b.click();b.recorder.onerror({error:"not-allowed"});assert.equal(b.w.active,false);assert.match(b.status.textContent,/denied/);
 b.click();b.recorder.onend();assert.equal(b.w.active,false);
});
test("composer integration does not auto-send, and gates by verified member",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(html,/id="diamondWakeButton"[^>]*aria-pressed="false"/);
 assert.match(html,/DiamondWakeListener\.mount\(\{[\s\S]*?isMember:\(\)=>authenticated&&watchdogMemberVerified/);
 assert.match(html,/Voice command added\. Review your draft before sending/);
 assert.match(html,/if\(action==="logout"\)\{watchdogMemberVerified=false;window\.diamondWakeWorkspace\?\.sync\(\)/);
});
test("ordinary browser never requests recognition even for a verified member",()=>{
 const a=fixture({installed:false});a.member(true);a.click();assert.equal(a.created,0);assert.equal(a.installs,1);assert.equal(a.signins,0);assert.match(a.status.textContent,/Add DIAMOND as an app/);
 const b=fixture({installed:false});b.click();assert.equal(b.created,0);assert.equal(b.installs,1);
});
test("installed verified member flashes once on activation and each actual wake, never incidental words",()=>{
 const a=fixture();a.member(true);a.click();assert.equal(a.flashes,1);a.result("I saw Diamond");assert.equal(a.flashes,1);
 a.result("Hey Diamond");assert.equal(a.flashes,2);a.result("Okay Diamond");assert.equal(a.flashes,3);
 a.result("Diamond, hello");assert.equal(a.flashes,4);assert.deepEqual(a.drafts,["hello"]);
 const b=fixture();b.member(true);b.click();const before=b.clears;b.click();assert.ok(b.clears>before);
});
test("viewport feedback is a one-second pointer-transparent white edge trace, reduced-motion alternative",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(html,/#diamondWakeTrace\{position:fixed;inset:0;[^}]*pointer-events:none;background:transparent/);
 assert.match(html,/#diamondWakeTrace rect\{fill:none;stroke:white/);
 assert.match(html,/diamondWakeEdge 1s linear both/);assert.match(html,/prefers-reduced-motion:reduce/);
 assert.match(html,/wakeTraceTimer=setTimeout\(clearWakeTrace,1000\)/);
});
