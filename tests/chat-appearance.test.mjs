import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
const code=await readFile(new URL("../diamond-appearance.js",import.meta.url),"utf8");
const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
function fixture(saved,systemDark){
 const storage=new Map(saved?[["diamondchat-theme",saved]]:[]),root={dataset:{},style:{}},listeners={},media={matches:systemDark,addEventListener(type,fn){this.listener=fn}};
 const window={addEventListener(type,fn){listeners[type]=fn},dispatchEvent(event){listeners[event.type]?.(event)}};
 const document={documentElement:root,currentScript:{getAttribute:()=> "diamondchat-theme"}};
 vm.runInNewContext(code,{window,document,matchMedia:()=>media,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail}}});
 return {root,window,media,storage,listeners};
}
test("Chat first visit defaults dark even when OS prefers white, then White and Automatic persist",()=>{
 const a=fixture(undefined,false);assert.equal(a.root.dataset.theme,"dark");assert.equal(a.window.DiamondAppearance.get(),"dark");assert.equal(a.storage.size,0);
 assert.equal(a.window.DiamondAppearance.set("light"),true);assert.equal(a.root.dataset.theme,"light");assert.equal(a.storage.get("diamondchat-theme"),"light");
 assert.equal(fixture("light",true).root.dataset.theme,"light");
 assert.equal(a.window.DiamondAppearance.set("auto"),true);assert.equal(a.root.dataset.theme,"light");assert.equal(a.storage.get("diamondchat-theme"),"auto");
 a.media.matches=true;a.media.listener();assert.equal(a.root.dataset.theme,"dark");assert.equal(fixture("auto",true).root.dataset.theme,"dark");
 a.media.matches=false;a.media.listener();assert.equal(a.root.dataset.theme,"light");
 assert.equal(a.window.DiamondAppearance.set("bogus"),false);assert.equal(a.storage.get("diamondchat-theme"),"auto");
});
test("Chat profile Settings has Dark, White, Automatic and loads first-paint helper before body",()=>{
 assert.match(html,/<script src="\/diamond-appearance\.js\?v=20261224\.1" data-diamond-appearance-key="diamondchat-theme"><\/script>/);
 assert.ok(html.indexOf("diamond-appearance.js")<html.indexOf("<body>"));
 assert.match(html,/<select id="appearance"><option value="dark">Dark<\/option><option value="light">White<\/option><option value="auto">Automatic<\/option>/);
 assert.match(html,/\$\("profileSettings"\)\.onclick=\(\)=>showWorkspaceSettings/);
 assert.match(html,/\$\("appearance"\)\.onchange=e=>\{window\.DiamondAppearance\?\.set\(e\.target\.value\)/);
 assert.match(html,/window\.addEventListener\("diamondappearancechange",syncChatAppearance\)/);
 assert.match(html,/html\[data-theme="light"\]\{color-scheme:light;--bg:#f4f0eb;--panel:#e9e2da;--text:#25201b/);
 assert.match(html,/html\[data-theme="light"\] \.bubble/);
});
