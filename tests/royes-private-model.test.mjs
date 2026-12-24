import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {DatabaseSync} from "node:sqlite";
import {hashSecret} from "../functions/api/_auth.js";
import {onRequestGet as getModel} from "../functions/api/royes/model.js";
import {parseVirtualActivity,phaseOf} from "../assets/royes/true3d/actions.mjs";
const token="g".repeat(43),cookie="diamond_guest="+token;
const request=(auth=true,query="")=>new Request("https://diamondchat.test/api/royes/model"+query,{headers:auth?{cookie}:{}});
const schema=await readFile(new URL("../migrations/001_premium_royes.sql",import.meta.url),"utf8");
const characters=await readFile(new URL("../migrations/002_premium_characters.sql",import.meta.url),"utf8");
async function fixture(premium){
 const sql=new DatabaseSync(":memory:");sql.exec(schema);sql.exec(characters);sql.exec("CREATE TABLE guest_sessions (token_hash TEXT PRIMARY KEY,owner_id TEXT,user_id TEXT,expires_at TEXT)");
 sql.prepare("INSERT INTO guest_sessions VALUES (?,?,?,?)").run(await hashSecret(token),"user1","user1","2999-01-01T00:00:00.000Z");
 if(premium)sql.prepare("INSERT INTO premium_entitlements(user_id,status,valid_until,provider,updated_at) VALUES (?,?,?,?,?)").run("user1","active","2999-01-01T00:00:00.000Z","manual_reviewed","2026-01-01");
 const DB={prepare(query){const stmt=sql.prepare(query);let values=[];return {bind(...args){values=args;return this},async first(){return stmt.get(...values)||null}}}};
 let reads=0,keys=[];const model=new ArrayBuffer(12);const dv=new DataView(model);dv.setUint32(0,0x46546c67,true);dv.setUint32(4,2,true);dv.setUint32(8,12,true);
 const png=new ArrayBuffer(12);new DataView(png).setUint32(0,0x89504e47);new DataView(png).setUint32(4,0x0d0a1a0a);
 const env={DB,ASSISTANT:{fetch(){}},ROYES_MODEL_KV:{async get(key,type){reads++;keys.push(key);assert.equal(type,"arrayBuffer");return key==="royce-hd-rig-v1.glb"?model:key==="royes-seated-portrait-v1.png"?png:null}}};
 return {env,sql,reads:()=>reads,keys};
}
test("private 3D bytes require a verified Premium ROYCE session, never exposed to guests/free",async()=>{
 for(const [premium,auth] of [[false,false],[false,true],[true,false]]){
  const f=await fixture(premium);try{const denied=await getModel({request:request(auth),env:f.env});assert.equal(denied.status,403);assert.equal(f.reads(),0);}finally{f.sql.close()}
 }
 const f=await fixture(true);try{const ok=await getModel({request:request(),env:f.env});assert.equal(ok.status,200);assert.equal(ok.headers.get("content-type"),"model/gltf-binary");assert.equal(ok.headers.get("cache-control"),"private, no-store");assert.equal(f.reads(),1);assert.equal((await ok.arrayBuffer()).byteLength,12);f.sql.exec("UPDATE premium_entitlements SET status='revoked'");assert.equal((await getModel({request:request(),env:f.env})).status,403);assert.equal(f.reads(),1);}finally{f.sql.close()}
});
test("missing storage or invalid bytes fail safely, no public fallback route",async()=>{
 const f=await fixture(true);try{delete f.env.ROYES_MODEL_KV;assert.equal((await getModel({request:request(),env:f.env})).status,503);f.env.ROYES_MODEL_KV={get:async()=>new ArrayBuffer(12)};assert.equal((await getModel({request:request(),env:f.env})).status,503)}finally{f.sql.close()}
});
test("virtual activities are allowlisted commands and phase boundaries explicitly represent completion",()=>{
 for(const [text,activity] of [["cook noodles","noodles"],["ROYCE, cook carrot","carrot"],["boil eggs","eggs"],["do artwork","art"],["cancel","cancel"],["delete repository",null]])assert.equal(parseVirtualActivity(text),activity);
 assert.equal(phaseOf("noodles",6).phase,"stir");assert.equal(phaseOf("noodles",12).phase,"complete");assert.equal(phaseOf("art",4).phase,"draw");assert.equal(phaseOf("art",9).phase,"complete");
});

test("private assets use persisted member character and fixed allowlisted keys",async()=>{
 const f=await fixture(true);try{
  assert.equal((await getModel({request:request(true,"?character=royes&format=portrait"),env:f.env})).status,403);
  assert.equal((await getModel({request:request(true,"?character=../../private"),env:f.env})).status,400);
  assert.equal(f.reads(),0);
  f.sql.prepare("INSERT INTO royes_character_selection(user_id,character,updated_at) VALUES(?,?,?)").run("user1","royes","2026-01-01");
  const portrait=await getModel({request:request(true,"?character=royes&format=portrait"),env:f.env});
  assert.equal(portrait.status,200);assert.equal(portrait.headers.get("content-type"),"image/png");
  const missing=await getModel({request:request(true,"?character=royes&format=model"),env:f.env});
  assert.equal(missing.status,503);
  assert.equal((await getModel({request:request(true,"?character=royce&format=model"),env:f.env})).status,403);
  assert.deepEqual(f.keys,["royes-seated-portrait-v1.png","royes-hd-rig-v1.glb"]);
 }finally{f.sql.close()}
});
