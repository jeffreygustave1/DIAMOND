import test from "node:test";import assert from "node:assert/strict";import {readFile} from "node:fs/promises";
test("role-aware message actions are canonical, reveal without layout jump and edit forks original",async()=>{const html=await readFile(new URL("../index.html",import.meta.url),"utf8");const js=await readFile(new URL("../diamond-message-actions.js",import.meta.url),"utf8");assert.match(html,/DiamondMessageActions\.attach/);assert.match(html,/source\.messages\.slice\(0,index\)/);assert.match(html,/\/api\/conversation-fork/);assert.match(html,/chats\.push\(branch\);current=branch/);assert.match(html,/regenerateOnly:true/);assert.match(js,/navigator\.share\(\{text:displayText\}\)/);assert.match(js,/clipboard\.writeText/);assert.match(js,/opacity:0;visibility:visible;pointer-events:none/);assert.match(js,/:focus-within .*pointer-events:auto/);assert.match(js,/@media\(hover:hover\) and \(pointer:fine\)/);assert.match(js,/role="user"/);assert.match(html,/onRegenerate:\(\)=>regenerateReplyTurn/);assert.match(html,/Attachments and shared screens are not reused/);assert.match(js,/scrollbar-width:none/);assert.doesNotMatch(js,/overflow:hidden!important/);});

import {onRequestPost as fork} from "../functions/api/conversation-fork.js";
test("saved fork checks owner and original selected turn before atomic prefix copy",async()=>{let batch=null,queries=[];const rows=[{role:"user",content:"first",created_at:"2026-01-01"},{role:"assistant",content:"reply",created_at:"2026-01-02"},{role:"user",content:"edit this",created_at:"2026-01-03"},{role:"assistant",content:"old answer",created_at:"2026-01-04"}];let owns=true;
 const db={prepare(sql){const entry={sql,args:[],bind(...a){entry.args=a;return entry},async first(){queries.push(sql);if(sql.includes("guest_sessions"))return {user_id:"member",owner_id:"owner"};if(sql.includes("conversations WHERE"))return owns?{id:"source",title:"Original"}:null;throw Error("unexpected")},async all(){queries.push(sql);return {results:rows}}};return entry},async batch(work){batch=work}};
 const call=(body,origin="https://diamondchat.pages.dev")=>fork({env:{DB:db},request:new Request("https://diamondchat.pages.dev/api/conversation-fork",{method:"POST",headers:{Origin:origin,Cookie:"diamond_guest="+"a".repeat(43),"Content-Type":"application/json"},body:JSON.stringify(body)})});
 const body={sourceId:"source",turnIndex:2,originalText:"edit this"};
 assert.equal((await call(body,"https://other.com")).status,403);owns=false;assert.equal((await call(body)).status,404);assert.equal(batch,null);owns=true;assert.equal((await call({...body,originalText:"mismatch"})).status,409);assert.equal(batch,null);
 const response=await call(body);assert.equal(response.status,201);const data=await response.json();assert.notEqual(data.id,"source");assert.deepEqual(data.messages,rows.slice(0,2).map(m=>({role:m.role,text:m.content})));assert.equal(batch.length,3);assert.ok(batch.every(x=>x.sql.startsWith("INSERT")));assert.equal(batch[1].args[1],data.id);assert.equal(batch[2].args[3],"reply");
});

import "../diamond-message-actions.js";
function actionFixture(role="user",withRetry=false,text="Selected turn only"){
 const handlers={},copied=[],shared=[],notes=[];let regenerated=0;const classes=new WeakMap();
 const doc={head:null,body:null,defaultView:{navigator:{clipboard:{writeText:async text=>copied.push(text)},share:async data=>shared.push(data)}},querySelector:()=>null,getElementById:()=>null,addEventListener:(name,fn)=>handlers[name]=fn,createTextNode:text=>({textContent:text})};
 const el=tag=>{const set=new Set(),x={tag,ownerDocument:doc,attrs:{},children:[],style:{},listeners:{},classList:{add:v=>set.add(v),remove:v=>set.delete(v),contains:v=>set.has(v)},getRootNode:()=>doc,setAttribute(k,v){this.attrs[k]=v},append(...c){this.children.push(...c)},appendChild(c){this.children.push(c)},contains(y){return y===x||this.children.includes(y)},addEventListener(k,fn){this.listeners[k]=fn}};classes.set(x,set);return x};
 doc.createElement=el;doc.head=el("head");doc.body=el("body");const row=el("row"),content=el("content");row.append(content);
 const nav=globalThis.DiamondMessageActions.attach(content,{text,role,row,onEdit:()=>{throw Error("should not run")},onRegenerate:withRetry?async()=>{regenerated++}:undefined,onStatus:t=>notes.push(t)});
 const target={closest:()=>null};const touch=(event,extra={})=>row.listeners[event]({pointerId:1,pointerType:"touch",clientX:4,clientY:4,target,...extra});
 return {doc,row,nav,handlers,copied,shared,notes,get regenerated(){return regenerated},touch};
}
test("AI reply offers copy/share and optional actual retry, never Edit or automatic external action",async()=>{
 const f=actionFixture("assistant",true),buttons=f.nav.children.filter(x=>x.tag==="button");
 assert.deepEqual(buttons.map(b=>b.attrs["aria-label"]),["Copy Diamond reply","Retry Diamond reply","Share Diamond reply"]);
 assert.equal(f.regenerated,0);assert.deepEqual(f.copied,[]);assert.deepEqual(f.shared,[]);
 await buttons[0].onclick();assert.deepEqual(f.copied,["Selected turn only"]);
 await buttons[1].onclick();assert.equal(f.regenerated,1);
 await buttons[2].onclick();assert.deepEqual(f.shared,[{text:"Selected turn only"}]);
 const a=actionFixture("assistant",false);assert.deepEqual(a.nav.children.filter(x=>x.tag==="button").map(x=>x.attrs["aria-label"]),["Copy Diamond reply","Share Diamond reply"]);
 const u=actionFixture("user",true);assert.deepEqual(u.nav.children.filter(x=>x.tag==="button").map(x=>x.attrs["aria-label"]),["Copy your message","Edit your message","Share your message"]);
});
test("touch reveal is tap/hold accessible, scroll motion does not reveal, outside and Escape dismiss",async()=>{
 const f=actionFixture("assistant");const open=()=>f.row.classList.contains("diamond-message-actions-open");
 assert.equal(open(),false);f.touch("pointerdown");f.touch("pointermove",{clientY:40});f.touch("pointerup");assert.equal(open(),false);
 f.touch("pointerdown");f.touch("pointerup");assert.equal(open(),true);
 f.handlers.pointerdown({target:{},composedPath:()=>[]});assert.equal(open(),false);
 f.touch("pointerdown");f.touch("pointerup");assert.equal(open(),true);f.row.listeners.keydown({key:"Escape",preventDefault(){},stopPropagation(){}});assert.equal(open(),false);
 f.touch("pointerdown");await new Promise(r=>setTimeout(r,470));assert.equal(open(),true);f.touch("pointerup");assert.equal(open(),true);f.touch("pointerdown");f.touch("pointerup");assert.equal(open(),false);assert.equal(f.regenerated,0);
});

import "../diamond-message-renderer.js";
test("assistant Copy/Share omits formatting but preserves literal code stars; user copy stays original",async()=>{
 const raw="**Desktop or laptop**: click `**literal**` or \\*star.";
 const a=actionFixture("assistant",false,raw),ab=a.nav.children.filter(x=>x.tag==="button");await ab[0].onclick();await ab[1].onclick();
 assert.deepEqual(a.copied,["Desktop or laptop: click **literal** or *star."]);assert.deepEqual(a.shared,[{text:"Desktop or laptop: click **literal** or *star."}]);
 const u=actionFixture("user",false,raw),ub=u.nav.children.filter(x=>x.tag==="button");await ub[0].onclick();assert.deepEqual(u.copied,[raw]);
});
