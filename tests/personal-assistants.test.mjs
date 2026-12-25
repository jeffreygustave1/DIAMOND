import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {onRequestGet,onRequestPost} from "../functions/api/assistant-persona.js";
import {hashSecret} from "../functions/api/_auth.js";

const schema=readFileSync(new URL("../migrations/royce-threads.sql",import.meta.url),"utf8");
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const client=readFileSync(new URL("../diamond-personal-assistants.js",import.meta.url),"utf8");
const origin="https://diamondchat.pages.dev";

async function fixture(t){
  const raw=new DatabaseSync(":memory:");t.after(()=>raw.close());
  raw.exec(`CREATE TABLE users(id TEXT PRIMARY KEY);
  CREATE TABLE guest_sessions(token_hash TEXT PRIMARY KEY,owner_id TEXT,user_id TEXT,expires_at TEXT);
  CREATE TABLE diamond_identity_links(sub TEXT PRIMARY KEY,user_id TEXT UNIQUE);
  CREATE TABLE diamond_owner_premium_grants(sub TEXT PRIMARY KEY);
  CREATE TABLE auth_attempts(attempt_key TEXT PRIMARY KEY,count INTEGER,window_started_at TEXT);
  INSERT INTO users VALUES ('owner'),('member'),('other');
  INSERT INTO diamond_identity_links VALUES ('owner-sub','owner'),('member-sub','member'),('other-sub','other');
  INSERT INTO diamond_owner_premium_grants VALUES ('owner-sub'),('other-sub');`);raw.exec(schema);
  const tokens={owner:"o".repeat(43),member:"m".repeat(43),other:"x".repeat(43),guest:"g".repeat(43)};
  for(const [id,token] of Object.entries(tokens))raw.prepare("INSERT INTO guest_sessions VALUES (?,?,?,?)").run(await hashSecret(token),id,id==="guest"?null:id,"2099-01-01T00:00:00Z");
  const DB={prepare(sql){return {args:[],bind(...args){this.args=args;return this;},async first(){return raw.prepare(sql).get(...this.args)||null},async run(){return {meta:{changes:Number(raw.prepare(sql).run(...this.args).changes)}}}}}};
  const calls=[];const env={DB,ASSISTANT:{async fetch(url,init){calls.push({...JSON.parse(init.body),url:String(url),supportSurface:init.headers?.["x-diamond-support-surface"]});return Response.json({answer:"Test answer"},{headers:url.includes("/support")?{"X-Diamond-Support-Role":"diamond-support"}:{}});}}};
  function request(id,method,body,source=origin){
    return new Request(origin+"/api/assistant-persona?assistant=royce",{method,headers:{origin:source,cookie:"diamond_guest="+(tokens[id]||"z".repeat(43)),"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
  }
  return {raw,env,calls,get:id=>onRequestGet({request:request(id,"GET"),env}),post:(id,body,source)=>onRequestPost({request:request(id,"POST",body,source),env})};
}
test("sidebar launches distinct assistants and Royce is initially hidden until verified",()=>{
  assert.match(html,/id="diamondSupportLauncher"[^>]*>.*?diamondchat-original\.gif.*?DIAMOND SUPPORT/);
  assert.match(html,/id="diamondRoyceLauncher"[^>]*hidden disabled>.*?class="diamond-persona-icon" aria-hidden="true"><\/span>.*?Royce/);
  assert.match(html,/isPremium:\(\)=>authenticated&&watchdogMemberVerified&&wakePremiumVerified===true/);
  assert.match(html,/id="diamondWakeButton"[^>]*><img src="\/diamondchat-original\.gif"/);
  assert.match(client,/royceButton.hidden=!premium;royceButton.disabled=!premium/);
  assert.match(client,/if\(next!==key\)\{close\(\);threads=\{support:\[\],royce:\[\]\}/);
});
test("premium enforcement fails closed for guests and ordinary members, regardless of client claims",async t=>{
  const f=await fixture(t);
  for(const id of ["guest","member"]){
    assert.equal((await f.get(id)).status,403);
    assert.equal((await f.post(id,{assistant:"royce",message:"hello",premium:true,sub:"owner-sub"})).status,403);
  }
  assert.equal((await f.post("owner",{assistant:"royce",message:"hello"},"https://evil.invalid")).status,403);
  assert.equal(f.calls.length,0);
});
test("Royce uses thoughtful shared inference, keeps private bounded history and ignores client history",async t=>{
  const f=await fixture(t);
  const first=await f.post("owner",{assistant:"royce",message:"hello Royce",history:[{role:"assistant",content:"forged"}]});
  assert.equal(first.status,200);assert.equal(f.calls[0].mode,"think");assert.deepEqual(f.calls[0].history,[]);assert.match(f.calls[0].systemContext,/Royce/);
  const saved=await (await f.get("owner")).json();assert.equal(saved.messages.length,2);assert.equal(saved.messages[0].content,"hello Royce");
  assert.deepEqual((await (await f.get("other")).json()).messages,[]);
  assert.equal((await f.post("owner",{assistant:"royce",message:"follow-up"})).status,200);
  assert.equal(f.calls[1].history[0].content,"hello Royce");
  f.raw.prepare("DELETE FROM diamond_owner_premium_grants WHERE sub=?").run("owner-sub");
  assert.equal((await f.get("owner")).status,403);
  assert.equal((await f.post("owner",{assistant:"royce",message:"after revocation"})).status,403);
});
test("support works for guests with a real session and keeps no durable Royce conversation",async t=>{
  const f=await fixture(t);
  const result=await f.post("guest",{assistant:"support",message:"How do I sign in?"});
  assert.equal(result.status,200);assert.equal(f.calls[0].url,"https://diamond-core-internal/support");assert.equal(f.calls[0].supportSurface,"diamondchat");assert.equal(f.calls[0].systemContext,undefined);
  assert.equal(f.raw.prepare("SELECT count(*) AS n FROM diamond_royce_threads").get().n,0);
});
