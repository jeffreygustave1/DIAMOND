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
