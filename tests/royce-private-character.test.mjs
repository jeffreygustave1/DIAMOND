import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {onRequestGet} from "../functions/api/royes/model.js";
import {hashSecret} from "../functions/api/_auth.js";
const origin="https://diamondchat.pages.dev", token={owner:"a".repeat(43),member:"b".repeat(43),guest:"c".repeat(43),owner2:"d".repeat(43)};
async function fixture(t){
 const raw=new DatabaseSync(":memory:");t.after(()=>raw.close());raw.exec(`CREATE TABLE users(id TEXT PRIMARY KEY);
 CREATE TABLE guest_sessions(token_hash TEXT PRIMARY KEY,owner_id TEXT,user_id TEXT,expires_at TEXT);
 CREATE TABLE diamond_identity_links(sub TEXT PRIMARY KEY,user_id TEXT UNIQUE);
 CREATE TABLE diamond_owner_premium_grants(sub TEXT PRIMARY KEY);
 CREATE TABLE auth_attempts(attempt_key TEXT PRIMARY KEY,count INTEGER,window_started_at TEXT);
 INSERT INTO users VALUES('owner'),('member'),('owner2'); INSERT INTO diamond_identity_links VALUES('one','owner'),('two','member'),('three','owner2'); INSERT INTO diamond_owner_premium_grants VALUES('one'),('three');`);
 for(const [user,id] of Object.entries(token))raw.prepare("INSERT INTO guest_sessions VALUES(?,?,?,?)").run(await hashSecret(id),user,user==="guest"?null:user,"2099-01-01T00:00:00Z");
 const calls=[];const env={DB:{prepare(sql){return {args:[],bind(...args){this.args=args;return this;},async first(){return raw.prepare(sql).get(...this.args)||null}}}},ROYES_MODEL_KV:{async get(key,format){calls.push([key,format]);return new ArrayBuffer(12)}}};
 function request(user,format="model",params="",headers={}){return onRequestGet({request:new Request(`${origin}/api/royes/model?character=royce&format=${format}${params}`,{headers:{cookie:user?"diamond_guest="+token[user]:"",...headers}}),env})}
 return {raw,env,calls,request};
}
test("guests, unentitled members, stale cookies, spoofed ownership and foreign origin cannot read any private asset",async t=>{
 const f=await fixture(t);for(const user of [null,"guest","member"]){let r=await f.request(user);assert.equal(r.status,403);assert.match(r.headers.get("Cache-Control"),/no-store/)}
 assert.equal((await f.request("member","model","",{"x-premium":"true","x-owner":"one"})).status,403);
 assert.equal((await f.request("owner","model","",{origin:"https://not-diamond.invalid"})).status,403);
 assert.equal((await f.request("owner","model","",{"sec-fetch-site":"cross-site"})).status,403);
 f.raw.exec("DELETE FROM guest_sessions WHERE user_id='owner'");assert.equal((await f.request("owner")).status,403);assert.deepEqual(f.calls,[]);
});
test("only fixed male model and portrait keys; unavailable storage and tamper fail closed; rate limit enforced",async t=>{
 const f=await fixture(t);assert.equal((await f.request("owner","../secrets")).status,400);assert.equal((await f.request("owner","model","&character=royes")).status,400);assert.equal((await f.request("owner","model","&key=private")).status,400);assert.deepEqual(f.calls,[]);
 assert.equal((await f.request("owner","portrait")).status,503);assert.deepEqual(f.calls[0],["royce-approved-portrait-v1.png","arrayBuffer"]);
 for(let i=0;i<8;i++)assert.equal((await f.request("owner")).status,503);assert.equal((await f.request("owner")).status,429);assert.equal(f.calls.length,17);assert.deepEqual(f.calls.slice(1,3),[["royce-hd-rig-v1.glb.part.000","arrayBuffer"],["royce-hd-rig-v1.glb.part.001","arrayBuffer"]]);
 delete f.env.ROYES_MODEL_KV;assert.equal((await f.request("owner2")).status,503);
});
const assets=process.env.DIAMOND_ROYCE_PRIVATE_TEST_DIR;
const readAsset=key=>{let b=key.startsWith("royce-hd-rig-v1.glb.part.")?readFileSync(join(assets,"royce-hd-rig-v1.glb")):readFileSync(join(assets,key));if(key.endsWith(".part.000"))b=b.subarray(0,2949120);if(key.endsWith(".part.001"))b=b.subarray(2949120);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
test("approved private bytes match pins and only an active Premium owner receives them",{skip:!assets},async t=>{
 const f=await fixture(t);let keys=[];f.env.ROYES_MODEL_KV.get=async(key,format)=>{keys.push([key,format]);return readAsset(key)};
 for(const [format,key,mime] of [["model","royce-hd-rig-v1.glb","model/gltf-binary"],["portrait","royce-approved-portrait-v1.png","image/png"]]){
  let r=await f.request("owner",format);assert.equal(r.status,200);assert.equal(r.headers.get("Content-Type"),mime);assert.equal(r.headers.get("Cross-Origin-Resource-Policy"),"same-origin");assert.match(r.headers.get("Cache-Control"),/no-store/);assert.deepEqual(Buffer.from(await r.arrayBuffer()),readFileSync(join(assets,key)));}
 assert.equal((await f.request("member","portrait")).status,403);assert.equal(keys.length,3);assert.deepEqual(keys.slice(0,2),[["royce-hd-rig-v1.glb.part.000","arrayBuffer"],["royce-hd-rig-v1.glb.part.001","arrayBuffer"]]);
 f.env.ROYES_MODEL_KV.get=async key=>key.endsWith(".part.001")?null:readAsset(key);assert.equal((await f.request("owner","model")).status,503);
 f.env.ROYES_MODEL_KV.get=async key=>{f.raw.exec("DELETE FROM diamond_owner_premium_grants WHERE sub='one'");return readAsset(key)};
 assert.equal((await f.request("owner","model")).status,403);
});
test("client uses same-origin private fetch, real 3D scene and destroys memory on entitlement loss; no owl or fake persona",()=>{
 const js=readFileSync(new URL("../diamond-royce-character.js",import.meta.url),"utf8"),runtime=readFileSync(new URL("../assets/royes/true3d/royce-scene.mjs",import.meta.url),"utf8");
 assert.match(js,/credentials:"same-origin",cache:"no-store"/);assert.match(js,/modelData:data/);assert.match(js,/URL\.revokeObjectURL/);assert.match(js,/assetController\?\.abort/);assert.match(js,/previous\?\.destroy/);assert.doesNotMatch(js,/🦉|localStorage|sessionStorage/);
 assert.match(runtime,/new THREE\.WebGLRenderer/);assert.match(runtime,/b\.isBone|b\?\.isBone/);assert.match(runtime,/quaternion\.slerp/);
});
