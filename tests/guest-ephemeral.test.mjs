import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {onRequestGet} from "../functions/api/conversations.js";
test("guest history is never read or restored",async()=>{
 let calls=0;const DB={prepare(){calls++;throw Error("Guest history must not query database");}};
 const r=await onRequestGet({request:new Request("https://diamondchat.pages.dev/api/conversations"),env:{DB}});
 assert.equal(r.status,401);assert.equal(calls,0);
});
test("member history uses verified server session owner only",async()=>{
 const queries=[];const DB={prepare(sql){queries.push(sql);return {bind(...args){queries.push(args);return {first:async()=>({user_id:"member",owner_id:"member"}),all:async()=>({results:[{id:"saved"}]})};}}}};
 const r=await onRequestGet({request:new Request("https://diamondchat.pages.dev/api/conversations?ownerId=forged",{headers:{Cookie:"diamond_guest="+"a".repeat(43)}}),env:{DB}});
 assert.equal(r.status,200);assert.equal((await r.json()).conversations[0].id,"saved");
 assert.ok(queries.some(args=>Array.isArray(args)&&args[0]==="member"));
 assert.ok(!queries.some(args=>Array.isArray(args)&&args[0]==="forged"));
});
test("client restores chats only after verified membership and never persists guest transcript",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(html,/localStorage\.removeItem\("dc-chats"\)/);
 assert.doesNotMatch(html,/localStorage\.(?:getItem|setItem)\("dc-chats"/);
 assert.match(html,/async function loadCloudHistory\(\)\{if\(!authenticated\)return/);
 assert.match(html,/expectedWorkspace:authenticated\?"member":"guest"/);
});
