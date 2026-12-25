import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
await import("../diamond-wake-listener.js");
const {mount,parseWake,allowedName,desktopBrowser}=globalThis.DiamondWakeListener;
function fixture({supported=true,consent=true,installed=true,desktop=false,premium=false}={}){
 let member=false,picker=null,pickerVisible=false,visibility,signins=0,installs=0,flashes=0,clears=0,created=0,recorder,aborted=0,drafts=[],scheduled=new Map(),serial=0,spoken=[],utterance,attrs={},listeners={};const status={textContent:""};
 const button={addEventListener(event,fn){listeners[event]=fn},setAttribute(k,v){attrs[k]=v},classList:{add(){},remove(){}}};
 const doc={hidden:false,addEventListener(_event,fn){visibility=fn}};
 class Recognition{constructor(){created++;recorder=this}start(){this.onstart()}abort(){aborted++}}
 const w=mount({button,status,isMember:()=>member,getMemberKey:()=>member?"test-member":"",hasVerifiedPremium:()=>premium,onPickerVisibility:value=>pickerVisible=value,onPicker:item=>picker=item,onClosePicker:()=>{picker=null},readPreference:async()=>({value:"",save(){}}),isInstalled:()=>installed,isDesktop:()=>desktop,install:note=>{installs++;note("Add DIAMOND as an app")},onFlash:()=>flashes++,clearFlash:()=>clears++,onSignIn:()=>signins++,onCommand:async x=>{drafts.push(x);return "answer "+x},synthesis:{speak(u){utterance=u;spoken.push(u.text)},cancel(){utterance=null}},Utterance:class{constructor(text){this.text=text}},doc,Recognition:supported?Recognition:null,confirm:()=>consent,schedule:(fn,ms)=>{const id=++serial;scheduled.set(id,{fn,ms});return id},cancel:id=>scheduled.delete(id)});
 return {w,attrs,status,drafts,spoken,finish:async()=>{await Promise.resolve();utterance?.onend()},click:()=>listeners.click(),pointer:(kind,event={})=>listeners[kind]?.({button:0,clientX:0,clientY:0,preventDefault(){},...event}),get picker(){return picker},get pickerVisible(){return pickerVisible},setPremium(value){premium=value;w.sync()},get installs(){return installs},get flashes(){return flashes},get clears(){return clears},get signins(){return signins},get created(){return created},get aborted(){return aborted},get recorder(){return recorder},member(value){member=value;w.sync()},hidden(){doc.hidden=true;visibility()},expire(){const found=[...scheduled].sort((a,b)=>a[1].ms-b[1].ms)[0];if(found){scheduled.delete(found[0]);found[1].fn()}},result(text){recorder.onresult({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:true})]})}};
}
test("guest never constructs speech recognizer; consent refusal and unsupported browser do not start",()=>{
 const a=fixture();a.click();assert.equal(a.signins,1);assert.equal(a.created,0);
 const b=fixture({consent:false});b.member(true);b.click();assert.equal(b.created,0);
 const c=fixture({supported:false});c.member(true);c.click();assert.equal(c.created,0);assert.match(c.status.textContent,/unavailable/);
});
test("wake prefix is anchored and command is dispatched and spoken",async()=>{
 assert.equal(parseWake("I saw Diamond"),null);assert.equal(parseWake("diamondback"),null);
 const a=fixture();a.member(true);a.click();assert.equal(a.attrs["aria-pressed"],"true");
 a.expire();a.result("I saw Diamond");assert.equal(a.drafts.length,0);
 a.result("Okay Diamond, hello there");assert.deepEqual(a.drafts,["hello there"]);assert.equal(a.aborted,1);await a.finish();assert.deepEqual(a.spoken,["answer hello there"]);assert.equal(a.w.active,false);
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
test("Awakening uses separate authorized chat turn and never writes the composer",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(html,/id="diamondWakeButton"[^>]*aria-pressed="false"/);
 assert.match(html,/DiamondWakeListener\.mount\(\{[\s\S]*?isMember:\(\)=>authenticated&&watchdogMemberVerified/);
 assert.match(html,/onCommand:sendAwakeningTurn/);assert.match(html,/expectedWorkspace:"member",conversationId:target.id,message:command,regenerateOnly:true/);
 assert.match(html,/if\(action==="logout"\)\{watchdogMemberVerified=false;wakePremiumVerified=false;window\.diamondWakeWorkspace\?\.sync\(\)/);
});
test("ordinary browser never requests recognition even for a verified member",()=>{
 const a=fixture({installed:false});a.member(true);a.click();assert.equal(a.created,0);assert.equal(a.installs,1);assert.equal(a.signins,0);assert.match(a.status.textContent,/Add DIAMOND as an app/);
 const b=fixture({installed:false});b.click();assert.equal(b.created,0);assert.equal(b.installs,1);
});
test("installed verified member flashes once on activation and each actual wake, never incidental words",()=>{
 const a=fixture();a.member(true);a.click();assert.equal(a.flashes,1);a.expire();a.result("I saw Diamond");assert.equal(a.flashes,1);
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
test("Premium long press opens picker without mic; free long press suppresses click with no picker",()=>{
 const a=fixture({premium:true});a.member(true);a.pointer("pointerdown");a.expire();assert.deepEqual(a.picker.premium,["ROYES","ROYCE"]);assert.equal(a.picker.current,"Diamond");a.pointer("pointerup");a.click();assert.equal(a.created,0);
 a.pointer("pointerdown");a.pointer("pointerup");a.click();assert.equal(a.created,1);
 const b=fixture();b.member(true);assert.equal(b.pickerVisible,false);b.pointer("pointerdown");b.expire();b.pointer("pointerup");b.click();assert.equal(b.picker,null);assert.equal(b.created,0);
 b.pointer("pointerdown");b.pointer("pointerup");b.click();assert.equal(b.created,1);
});
test("only verified Premium picker offers all three allowlisted wake names",()=>{
 assert.equal(allowedName("Custom",true),"");assert.equal(allowedName("ROYES",false),"");assert.equal(allowedName("ROYCE",true),"ROYCE");assert.equal(allowedName("ROYES",true),"ROYES");assert.equal(allowedName("ROYES",1),"");
 const a=fixture({premium:true});a.member(true);assert.equal(a.pickerVisible,true);a.w.openPicker();assert.deepEqual(a.picker.premium,["ROYES","ROYCE"]);assert.equal(a.picker.save("Custom"),"Choose an available wake name.");assert.equal(a.picker.save("ROYES"),"");
 a.click();a.expire();a.result("Hey Royce, wrong");assert.equal(a.drafts.length,0);a.result("Hey Royes, hello");assert.deepEqual(a.drafts,["hello"]);
 a.w.openPicker();assert.equal(a.picker.save("ROYCE"),"");a.click();a.result("Hey Royce, hello again");assert.deepEqual(a.drafts,["hello","hello again"]);
 a.setPremium(false);a.w.openPicker();assert.equal(a.picker,null);assert.equal(a.pickerVisible,false);a.click();a.result("Hey Diamond, free");assert.deepEqual(a.drafts,["hello","hello again","free"]);
 a.member(false);assert.equal(a.picker,null);a.w.openPicker();assert.equal(a.pickerVisible,false);
 const b=fixture({premium:"true"});b.member(true);b.w.openPicker();assert.equal(b.picker,null);assert.equal(b.pickerVisible,false);
});
test("ordinary browser long press shows install instructions without menu or recognition",()=>{
 const a=fixture({installed:false,premium:true});a.member(true);a.pointer("pointerdown");a.expire();assert.equal(a.picker,null);assert.equal(a.created,0);assert.match(a.status.textContent,/Add DIAMOND as an app/);
});
test("production has no active Premium entitlement and accessible picker defaults hidden",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(html,/wakePremiumVerified=watchdogMemberVerified&&d\?\.entitlements\?\.premium===true/);assert.match(html,/hasVerifiedPremium:\(\)=>authenticated&&watchdogMemberVerified&&wakePremiumVerified===true/);assert.match(html,/id="diamondWakeNameButton"[^>]*hidden/);
 assert.match(html,/\["Diamond",\.\.\.premium\]/);
});
test("desktop right-click opens Premium picker, free right-click does nothing, next left-click works",()=>{
 const a=fixture({premium:true});a.member(true);let prevented=false;a.pointer("contextmenu",{preventDefault(){prevented=true}});assert.equal(prevented,true);assert.equal(a.picker.current,"Diamond");assert.equal(a.created,0);
 a.pointer("pointerdown",{button:0});a.pointer("pointerup");a.click();assert.equal(a.created,1);assert.equal(a.w.active,true);
 a.pointer("pointerdown",{button:0});a.pointer("pointerup");a.click();assert.equal(a.w.active,false);
 const b=fixture();b.member(true);b.pointer("contextmenu");assert.equal(b.picker,null);assert.equal(b.created,0);b.pointer("pointerdown");b.pointer("pointerup");b.click();assert.equal(b.created,1);
});

test("desktop browser eligibility needs nonmobile desktop UA, fine pointer and hover; iPadOS desktop mode and touch hybrid fail closed",()=>{
 const media=q=>({matches:q==="(hover: hover) and (pointer: fine)"});
 assert.equal(desktopBrowser({userAgent:"Mozilla/5.0 (Windows NT 10.0; Win64; x64)",maxTouchPoints:0},media),true);
 assert.equal(desktopBrowser({userAgent:"Mozilla/5.0 (Macintosh; Intel Mac OS X)",platform:"MacIntel",maxTouchPoints:0},media),true);
 assert.equal(desktopBrowser({userAgent:"Mozilla/5.0 (Macintosh; Intel Mac OS X)",platform:"MacIntel",maxTouchPoints:5},media),false);
 assert.equal(desktopBrowser({userAgent:"Android 15; Tablet"},media),false);
 assert.equal(desktopBrowser({userAgent:"iPhone"},media),false);
 assert.equal(desktopBrowser({userAgent:"Windows NT 10.0"},()=>({matches:false})),false);
 assert.equal(desktopBrowser({userAgent:"Windows NT 10.0"},q=>({matches:true})),false);
 assert.equal(desktopBrowser({},media),false);
});
test("verified desktop member may foreground listen without app; guest remains gated; Premium right-click opens names",()=>{
 const a=fixture({installed:false,desktop:true,premium:true});a.click();assert.equal(a.signins,1);assert.equal(a.created,0);a.member(true);
 let prevented=false;a.pointer("contextmenu",{preventDefault(){prevented=true}});assert.equal(prevented,true);assert.deepEqual(a.picker.premium,["ROYES","ROYCE"]);
 a.pointer("pointerdown");a.pointer("pointerup");a.click();assert.equal(a.w.active,true);assert.equal(a.installs,0);a.hidden();assert.equal(a.w.active,false);
 const b=fixture({installed:false,desktop:true});b.member(true);let freePrevented=false;b.pointer("contextmenu",{preventDefault(){freePrevented=true}});assert.equal(freePrevented,false);assert.equal(b.picker,null);b.click();assert.equal(b.w.active,true);
});

test("explicit tap accepts first question directly and speaks without draft; hiding cancels pending speech",async()=>{
 const a=fixture();a.member(true);a.click();a.result("what time is it");assert.deepEqual(a.drafts,["what time is it"]);assert.equal(a.aborted,1);await Promise.resolve();assert.deepEqual(a.spoken,["answer what time is it"]);a.hidden();assert.equal(a.w.active,false);
 const b=fixture();b.member(true);b.click();b.result("hello");b.hidden();await Promise.resolve();assert.equal(b.spoken.length,0);
});
