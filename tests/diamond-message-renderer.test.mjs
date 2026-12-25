import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";import "../diamond-message-renderer.js";
const renderer=globalThis.DiamondMessageRenderer;
function fixture(){
 const doc={head:null,createTextNode:text=>({tag:"#text",textContent:text}),createElement:tag=>el(tag)};
 const el=tag=>({tag,ownerDocument:doc,children:[],dataset:{},classList:{add(){}},appendChild(c){this.children.push(c)},replaceChildren(...c){this.children=c},getRootNode:()=>doc});
 doc.head=el("head");return {doc,bubble:el("div")};
}
const flatten=node=>[node,...(node.children||[]).flatMap(flatten)];
test("exact screen-share guide displays semantic bold without raw stars",()=>{
 const f=fixture(),text="Hey! 😊 I’m here.\n\n**Desktop or laptop:** Join a voice channel.\n\n**Phone or tablet:** Tap Show voice controls.";
 const result=renderer.render(f.bubble,text),elements=flatten(f.bubble);
 assert.equal(result,"Hey! 😊 I’m here.\n\nDesktop or laptop: Join a voice channel.\n\nPhone or tablet: Tap Show voice controls.");
 assert.deepEqual(elements.filter(x=>x.tag==="strong").map(x=>x.children[0].textContent),["Desktop or laptop:","Phone or tablet:"]);
 assert.equal(elements.filter(x=>x.tag==="#text"&&x.textContent.includes("**")).length,0);
});
test("headings, lists, code, math and escaped stars render and copy predictably",()=>{
 const f=fixture(),text="# Steps\n\n1. **Open** menu\n2. Use `2**3`\n\n\\*literal star and 2*3*4\n\n\x60\x60\x60js\nconst x = '**literal**';\n\x60\x60\x60";
 const result=renderer.render(f.bubble,text),els=flatten(f.bubble);
 assert.ok(els.some(x=>x.tag==="h3"));assert.ok(els.some(x=>x.tag==="ol"));assert.equal(els.filter(x=>x.tag==="li").length,2);
 assert.ok(els.some(x=>x.tag==="code"&&x.textContent==="2**3"));assert.ok(els.some(x=>x.tag==="code"&&x.textContent==="const x = '**literal**';"));assert.match(result,/\*literal star and 2\*3\*4/);assert.match(result,/1\. Open menu/);
});
test("untrusted HTML and links cannot create executable content or unsafe schemes",()=>{
 const f=fixture(),text="<img src=x onerror=alert(1)> <script>evil</script> [safe](https://example.com/path) [bad](javascript:evil) [private](https://127.0.0.1) ![image](https://example.com/image.png)";
 const result=renderer.render(f.bubble,text),els=flatten(f.bubble),anchors=els.filter(x=>x.tag==="a");
 assert.equal(els.some(x=>["img","script","iframe"].includes(x.tag)),false);assert.equal(anchors.length,1);assert.equal(anchors[0].href,"https://example.com/path");assert.equal(anchors[0].rel,"noopener noreferrer");assert.equal(anchors[0].target,"_blank");assert.match(result,/<img src=x onerror=alert\(1\)>/);assert.match(result,/javascript:evil/);
 for(const url of ["javascript:alert(1)","data:text/html,x","file:///secret","http://example.com","https://evil.com@trusted.com","https://127.0.0.1","https://service.internal"])assert.equal(renderer.safeLink(url),null,url);
 const js=readFileSync(new URL("../diamond-message-renderer.js",import.meta.url),"utf8");assert.doesNotMatch(js,/innerHTML\s*=|insertAdjacentHTML|\beval\s*\(|\bfetch\s*\(/);
});
test("canonical Chat mounts same renderer only for assistant bubbles, raw text absent from row HTML",()=>{
 const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");assert.match(html,/diamond-message-renderer\.js/);assert.match(html,/turn\.role==="assistant"&&window\.DiamondMessageRenderer\)window\.DiamondMessageRenderer\.render\(bubble,raw\)/);assert.match(html,/else bubble\.textContent=raw/);assert.doesNotMatch(html,/function formatText\(/);
});

function interactiveFixture(){
 const copied=[],downloaded=[],objects=new Map(),revoked=[],timers=[];
 let serial=0;
 const doc={head:null,createTextNode:text=>({tag:"#text",textContent:text}),createElement:tag=>el(tag),
 defaultView:{navigator:{clipboard:{writeText:async text=>{copied.push(text)}}},
 URL:{createObjectURL:blob=>{const id="blob:test/"+(++serial);objects.set(id,blob);return id},revokeObjectURL:id=>{objects.delete(id);revoked.push(id)}},setTimeout:fn=>timers.push(fn)}};
 const el=tag=>({tag,ownerDocument:doc,children:[],dataset:{},attrs:{},events:{},classList:{add(){}},appendChild(c){this.children.push(c)},append(...c){this.children.push(...c)},replaceChildren(...c){this.children=c},setAttribute(name,value){this.attrs[name]=value},addEventListener(name,fn){this.events[name]=fn},getRootNode:()=>doc,click(){if(tag==="a")downloaded.push({filename:this.download,href:this.href});return this.events.click?.({})}});
 doc.head=el("head");
 return {doc,bubble:el("div"),copied,downloaded,objects,revoked,timers};
}
test("Roblox code can be copied or downloaded as exact literal Luau without executing it",async()=>{
 const f=interactiveFixture(),fence="\x60\x60\x60";
 const code='local msg = "<&> 🎮"\nprint(msg)';
 renderer.render(f.bubble,"Paste into Command Bar.\n\n"+fence+"luau\n"+code+"\n"+fence);
 const els=flatten(f.bubble),copy=els.find(x=>x.textContent==="Copy code"),download=els.find(x=>x.textContent==="Download .luau");
 assert.ok(copy);assert.ok(download);assert.equal(f.copied.length,0);assert.equal(f.downloaded.length,0);
 await copy.click();assert.deepEqual(f.copied,[code]);
 download.click();assert.equal(f.downloaded[0].filename,"DiamondScript.luau");
 assert.equal(await f.objects.get(f.downloaded[0].href).text(),code);
 assert.ok(els.some(x=>x.textContent==="Download .rbxmx"));
 assert.ok(els.some(x=>x.attrs?.role==="status"&&/review before running/i.test(x.textContent)));
 f.timers.forEach(fn=>fn());assert.equal(f.objects.size,0);assert.equal(f.revoked.length,1);
});
test("each complete code block gets its own literal copy action; incomplete or truncated code does not export",async()=>{
 const f=interactiveFixture(),fence="\x60\x60\x60";
 renderer.render(f.bubble,fence+"python\nprint('<script>')\n"+fence+"\n"+fence+"luau\nreturn 42\n"+fence+"\n"+fence+"lua\nunfinished...");
 const els=flatten(f.bubble),copies=els.filter(x=>x.textContent==="Copy code");
 assert.equal(copies.length,2);assert.equal(els.filter(x=>x.textContent==="Download .luau").length,1);
 await copies[1].click();await copies[0].click();
 assert.deepEqual(f.copied,["return 42","print('<script>')"]);
 const truncated=interactiveFixture();
 renderer.render(truncated.bubble,fence+"lua\nreturn 1\n"+fence+"\n"+"x".repeat(64000));
 assert.equal(flatten(truncated.bubble).some(x=>x.textContent==="Download .luau"||x.textContent==="Copy code"),false);
});
test("copy permission denial is honest and keeps code available",async()=>{
 const f=interactiveFixture(),fence="\x60\x60\x60";
 f.doc.defaultView.navigator.clipboard.writeText=async()=>{throw Error("permission denied")};
 renderer.render(f.bubble,fence+"lua\nreturn nil\n"+fence);
 const els=flatten(f.bubble);
 await els.find(x=>x.textContent==="Copy code").click();
 assert.ok(els.some(x=>x.attrs?.role==="status"&&/^Could not copy/.test(x.textContent)));
 assert.ok(els.some(x=>x.tag==="code"&&x.textContent==="return nil"));
});
