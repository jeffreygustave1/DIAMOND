import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";import "../diamond-composer.js";
const source=readFileSync(new URL("../diamond-composer.js",import.meta.url),"utf8");
function fixture({allowModes=true,allowVoice=false,allowScreen=false,...customConfig}={}){
 let member=false,sent=0,mode="auto",stops=0,screens=[];const events={};const doc={addEventListener:(k,fn)=>events[k]=fn};
 const el=(id)=>({id,hidden:false,attrs:{},dataset:{},listeners:{},children:[],nested:{},classList:{add(){},toggle(){},remove(){}},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},removeAttribute(k){delete this.attrs[k]},append(x){this.children.push(x)},addEventListener(k,fn){this.listeners[k]=fn},focus(){this.focused=true},querySelector(key){return this.nested[key]||(this.nested[key]=el("nested"))},querySelectorAll(){return []}});doc.createElement=el;
 const ref={};const container=el("container");container.ownerDocument=doc;container.contains=()=>false;Object.defineProperty(container,"innerHTML",{set(html){container.html=html;for(const m of html.matchAll(/id="([^"]+)"/g))ref[m[1]]=el(m[1])}});container.querySelector=sel=>ref[sel.slice(1)]||null;
 const draft=el("draft"),status=el("status");const c=globalThis.DiamondComposer.mount({container,draft,idPrefix:"test",status,allowModes,allowVoice,allowScreen,isMember:()=>member,onSend:()=>sent++,onMode:m=>mode=m,onScreenShare:m=>screens.push(m),onStopScreenShare:()=>stops++,...customConfig});
 return {c,container,draft,status,events,member(v){member=v;c.refreshAccess()},get sent(){return sent},get mode(){return mode},get stops(){return stops},screens};
}
test("same canonical menu mounts with host-scoped IDs, guest Auto and member gating",()=>{const a=fixture(),b=fixture();assert.match(a.container.html,/data-diamond-options="true"/);assert.match(a.container.html,/https:\/\/diamondchat.pages.dev\/api\/brand-logo/);assert.equal(a.c.setMode("think"),"auto");a.member(true);assert.equal(a.c.setMode("think"),"think");assert.equal(b.c.mode,"auto");a.member(false);assert.equal(a.c.mode,"auto");assert.notEqual(a.c,b.c);});
test("keyboard enter explicitly sends; shift and IME do not; support omits mode and screen",()=>{const f=fixture({allowModes:false});assert.equal(f.c.refs.modeMenu,null);assert.equal(f.c.refs.selected,null);const fire=(extra={})=>f.draft.listeners.keydown({key:"Enter",preventDefault(){},...extra});fire({shiftKey:true});fire({isComposing:true});fire({keyCode:229});assert.equal(f.sent,0);fire();assert.equal(f.sent,1);assert.equal(f.c.setMode("creative"),"auto");});
test("stable hosted source has no visible Send or unsupported recorder; screen callback is explicit",()=>{assert.doesNotMatch(source,/>Send<\/button>/);assert.match(source,/disabled hidden title="Audio voice notes/);assert.match(source,/onScreenShare\("selected"\)/);assert.match(source,/onScreenShare\("live"\)/);assert.match(source,/setScreenState/);});

test("canonical screen capability invokes host only after explicit menu action and stops only active share",()=>{const f=fixture({allowModes:false,allowScreen:true});assert.equal(f.screens.length,0);assert.equal(f.stops,0);f.c.refs.selected.listeners.click();assert.deepEqual(f.screens,["selected"]);f.c.setScreenState({active:true,live:false});assert.equal(f.c.refs.stopScreen.hidden,false);f.c.refs.stopScreen.listeners.click();assert.equal(f.stops,1);f.c.setScreenState({active:false,live:false});assert.equal(f.c.refs.stopScreen.hidden,true);f.c.refs.live.listeners.click();assert.deepEqual(f.screens,["selected","live"]);});
test("shadow-root composed path preserves popup when user clicks inside it",()=>{const f=fixture({allowModes:false});f.c.refs.menu.hidden=false;const target={closest:()=>null};f.events.pointerdown({target,composedPath:()=>[target,f.container]});assert.equal(f.c.refs.menu.hidden,false);f.events.pointerdown({target,composedPath:()=>[target]});assert.equal(f.c.refs.menu.hidden,true);});

test("ordinary product composer uses product branding and only registered permission-gated host actions",()=>{
 let permit=false;const actionsCalled=[];
 const f=fixture({variant:"host-actions",brandLogo:"https://diamond-lounge.pages.dev/diamond.gif",actions:[{id:"emoji",label:"Emoji"},{id:"gif",label:"GIF"},{id:"gifts",label:"Gifts"},{id:"gifts",label:"Duplicate"},{id:"invalid<script>",label:"Ignore"},{id:"unsafe-label",label:"<img onerror=wrong>"}],isActionAllowed:id=>id!=="gifts"||permit,onAction:id=>actionsCalled.push(id),keyboardSend:false});
 assert.equal(f.c.refs.mic,null);assert.equal(f.c.refs.modeMenu,null);assert.equal(f.c.refs.live,null);assert.equal(f.c.refs.launcher.querySelector("img").src,"https://diamond-lounge.pages.dev/diamond.gif");assert.equal(f.c.refs.launcher.getAttribute("aria-label"),"Open message options");assert.equal(f.draft.listeners.keydown,undefined);
 const buttons=f.c.refs.menu.children;assert.deepEqual(buttons.map(b=>b.dataset.diamondAction),["emoji","gif","gifts","unsafe-label"]);assert.equal(buttons[3].children[0].textContent,"<img onerror=wrong>");assert.equal(buttons[2].disabled,true);buttons[2].listeners.click({});assert.deepEqual(actionsCalled,[]);buttons[0].listeners.click({});assert.deepEqual(actionsCalled,["emoji"]);permit=true;f.c.refreshActions();assert.equal(buttons[2].disabled,false);buttons[2].listeners.click({});assert.deepEqual(actionsCalled,["emoji","gifts"]);
 assert.equal(f.c.setMode("think"),"auto");
 const unsafe=fixture({variant:"host-actions",brandLogo:"javascript:alert(1)",actions:[{id:"emoji",label:"Emoji"}]});assert.equal(unsafe.c.refs.launcher.querySelector("img").src,"https://diamondchat.pages.dev/api/brand-logo");
});

test("AI composer opt-in host actions preserve AI controls and require real permission callback",()=>{
 const ids=[],perms=new Set(["user-studio"]),f=fixture({allowModes:true,allowVoice:true,allowScreen:true,hostActions:[{id:"user-studio",label:"User Studio"},{id:"voice-studio",label:"Voice Studio"},{id:"try-singing",label:"Try Singing"},{id:"user-studio",label:"Duplicate"}],onAction:id=>ids.push(id),isActionAllowed:id=>perms.has(id)});
 assert.ok(f.c.refs.mic);assert.ok(f.c.refs.modeMenu);assert.ok(f.c.refs.selected);assert.equal(f.c.refs.mic.disabled,true); // fixture intentionally has no voice service
 assert.equal(f.c.mode,"auto");assert.equal(f.c.setMode("think"),"auto");
 const buttons=f.c.refs.menu.children;assert.deepEqual(buttons.map(x=>x.dataset.diamondAction),["user-studio","voice-studio","try-singing"]);assert.equal(buttons[0].disabled,false);assert.equal(buttons[1].disabled,true);buttons[1].listeners.click({});assert.deepEqual(ids,[]);buttons[0].listeners.click({});assert.deepEqual(ids,["user-studio"]);
 perms.delete("user-studio");perms.add("voice-studio");f.c.refreshActions();assert.equal(buttons[0].disabled,true);assert.equal(buttons[1].disabled,false);buttons[1].listeners.click({});assert.deepEqual(ids,["user-studio","voice-studio"]);
 const none=fixture({allowModes:false,hostActions:[{id:"locked",label:"Locked"}],onAction:()=>{throw Error("must not execute")}});assert.equal(none.c.refs.menu.children[0].disabled,true);none.c.refs.menu.children[0].listeners.click({});
 const ordinary=fixture({variant:"host-actions",actions:[{id:"emoji",label:"Emoji"}],hostActions:[{id:"try-singing",label:"Ignore"}],onAction:()=>{}});assert.deepEqual(ordinary.c.refs.menu.children.map(x=>x.dataset.diamondAction),["emoji"]);
 const external=fixture({allowModes:false,allowVoice:false,allowScreen:false});assert.equal(external.c.refs.launcher.hidden,true);assert.equal(external.c.refs.menu.children.length,0);
});

test("current page Live capability is independently available without native tab capture, only explicit callback",()=>{
 const f=fixture({allowModes:false,allowScreen:false,allowLive:true,liveContext:true});
 assert.equal(f.c.refs.selected,null);assert.ok(f.c.refs.live);assert.match(f.container.html,/Current page content only · no screen capture. Context is included only when you ask/);
 assert.deepEqual(f.screens,[]);f.c.refs.live.listeners.click();assert.deepEqual(f.screens,["live"]);f.c.setScreenState({active:true,live:true});assert.equal(f.c.refs.launcher.getAttribute("aria-label"),"Open Diamond options; current page context active");assert.equal(f.c.refs.stopScreen.textContent,"Stop live context");assert.equal(f.c.refs.stopScreen.hidden,false);f.c.refs.stopScreen.listeners.click();assert.equal(f.stops,1);f.c.setScreenState({active:false,live:false});assert.equal(f.c.refs.stopScreen.hidden,true);
 const denied=fixture({allowModes:false,allowScreen:false,allowLive:true,liveContext:true,onScreenShare:undefined});assert.equal(denied.c.refs.live,null);assert.equal(denied.c.refs.launcher.hidden,true);
 const general=fixture({allowModes:false,allowScreen:true});assert.ok(general.c.refs.selected);assert.ok(general.c.refs.live);assert.match(general.container.html,/Choose a browser tab. Diamond analyzes changing screen content/);
});

test("shared left plus opens only actual attachment callbacks with explicit permission and focus",()=>{
 const events={},doc={addEventListener(k,fn){events[k]=fn}},make=(id)=>({id,hidden:false,attrs:{},dataset:{},children:[],listeners:{},setAttribute(k,v){this.attrs[k]=v},append(...els){this.children.push(...els)},replaceChildren(...els){this.children=els},classList:{add(){}},addEventListener(k,fn){this.listeners[k]=fn},focus(){this.focused=true},querySelector(){return this.children.find(x=>!x.disabled)||null}});doc.createElement=make;
 const container=make("left");container.ownerDocument=doc;container.contains=()=>false;const status=make("status"),calls=[];let media=true;
 const plus=globalThis.DiamondComposer.mountPlus({container,status,idPrefix:"left",actions:[{id:"media",label:"Choose image or video"},{id:"camera-studio",label:"Open camera studio"}],isActionAllowed:id=>id==="media"&&media,onAction:id=>calls.push(id)});
 assert.equal(plus.refs.launcher.attrs["aria-label"],"Add attachments");assert.equal(plus.refs.menu.hidden,true);assert.deepEqual(calls,[]);
 plus.refs.launcher.listeners.click({stopPropagation(){}});assert.equal(plus.refs.menu.hidden,false);const [image,camera]=plus.refs.menu.children;assert.equal(image.disabled,false);assert.equal(camera.disabled,true);camera.listeners.click({});assert.deepEqual(calls,[]);
 media=false;image.listeners.click({});assert.deepEqual(calls,[]);media=true;plus.refreshActions();image.listeners.click({});assert.deepEqual(calls,["media"]);assert.equal(plus.refs.menu.hidden,true);assert.equal(plus.refs.launcher.focused,true);
 plus.refs.launcher.listeners.click({stopPropagation(){}});plus.refs.menu.listeners.keydown({key:"Escape",preventDefault(){},stopPropagation(){}});assert.equal(plus.refs.menu.hidden,true);
 const empty=make("empty");empty.ownerDocument=doc;empty.contains=()=>false;const unavailable=globalThis.DiamondComposer.mountPlus({container:empty,idPrefix:"empty",actions:[]});assert.equal(unavailable.refs.launcher.hidden,true);
});

test("selected picker copy override is scoped and plain; current-page Live wording stays independent",()=>{
 const f=fixture({allowModes:false,allowScreen:true,allowLive:true,liveContext:true,selectedLabel:"Share a selected tab, window or screen",selectedDescription:"No audio; a frame is sent only when you ask. Whole screens may include private data."});
 assert.equal(f.c.refs.selected.querySelector("strong").textContent,"Share a selected tab, window or screen");
 assert.match(f.c.refs.selected.querySelector("small").textContent,/private data/);
 assert.match(f.c.refs.live.querySelector("small").textContent,/Current page content only/);
 assert.deepEqual(f.screens,[]);f.c.refs.selected.listeners.click();assert.deepEqual(f.screens,["selected"]);
});
