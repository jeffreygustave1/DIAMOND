import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { onRequestGet } from "../functions/api/auth/me.js";
import { hashSecret } from "../functions/api/_auth.js";

const schema=readFileSync(new URL("../migrations/owner-premium.sql",import.meta.url),"utf8");
async function fixture(t,{withGrants=true}={}){
  const raw=new DatabaseSync(":memory:");
  t.after(()=>raw.close());
  raw.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL);
    CREATE TABLE guest_sessions(token_hash TEXT PRIMARY KEY, owner_id TEXT, user_id TEXT, expires_at TEXT);
    CREATE TABLE diamond_identity_links(sub TEXT PRIMARY KEY,user_id TEXT UNIQUE,diamond_id TEXT);
    INSERT INTO users VALUES ('owner','owner@identity.invalid'),('member','member@identity.invalid'),('local','local@example.invalid');
    INSERT INTO diamond_identity_links VALUES ('owner-sub','owner','owner-name'),('other-sub','member','owner-name');`);
  if(withGrants){raw.exec(schema);raw.prepare("INSERT INTO diamond_owner_premium_grants VALUES (?,?)").run("owner-sub",new Date().toISOString());}
  const queries=[];const DB={prepare(sql){queries.push(sql);return {args:[],bind(...args){this.args=args;return this;},async first(){return raw.prepare(sql).get(...this.args)||null;},async all(){return {results:raw.prepare(sql).all(...this.args)};}};}};
  const tokens={owner:"o".repeat(43),member:"m".repeat(43),local:"l".repeat(43),guest:"g".repeat(43),expired:"e".repeat(43)};
  for(const [key,token] of Object.entries(tokens)){
    const user=key==="guest"?null:key==="expired"?"owner":key;
    raw.prepare("INSERT INTO guest_sessions VALUES (?,?,?,?)").run(await hashSecret(token),user||"guest",user,key==="expired"?"2000-01-01T00:00:00Z":"2099-01-01T00:00:00Z");
  }
  async function me(key,extra={},scope="premium=true"){
    const request=new Request("https://diamondchat.pages.dev/api/auth/me?"+scope,{headers:{...(tokens[key]?{cookie:"diamond_guest="+tokens[key]}:{}),...extra}});
    const response=await onRequestGet({request,env:{DB}});
    assert.equal(response.status,200);
    assert.equal(response.headers.get("cache-control"),"no-store");
    return response.json();
  }
  return {raw,me,queries};
}
test("owner grant follows the verified DIAMOND subject across refresh and rename, not username",async t=>{
  const {raw,me}=await fixture(t);
  const initial=await me("owner");
  assert.equal(initial.authenticated,true);
  assert.equal(initial.entitlements.premium,true);
  assert.equal(Object.hasOwn(initial,"sub"),false);
  raw.prepare("UPDATE diamond_identity_links SET diamond_id=? WHERE sub=?").run("renamed-owner","owner-sub");
  assert.equal((await me("owner")).entitlements.premium,true);
  assert.equal((await me("member")).entitlements.premium,false);
});
test("guest, expired session and ordinary member cannot spoof owner premium",async t=>{
  const {me}=await fixture(t);
  for(const key of ["member","local","guest","expired","missing"]){
    const result=await me(key,{"x-diamond-premium":"true","x-diamond-sub":"owner-sub"});
    assert.notEqual(result.entitlements?.premium,true);
  }
});
test("grant revocation and missing storage fail closed without breaking member sign-in",async t=>{
  const a=await fixture(t);
  a.raw.prepare("DELETE FROM diamond_owner_premium_grants WHERE sub=?").run("owner-sub");
  assert.equal((await a.me("owner")).entitlements.premium,false);
  const b=await fixture(t,{withGrants:false});
  const result=await b.me("owner");
  assert.equal(result.authenticated,true);
  assert.equal(result.entitlements.premium,false);
});

test("lightweight Premium scope requires same live cookie and omits profile, linked metadata and raw subject",async t=>{
 const {raw,me,queries}=await fixture(t);queries.length=0;
 const result=await me("owner",{},"scope=premium-check");
 assert.deepEqual(result,{authenticated:true,email:null,diamondId:"owner-name",entitlements:{premium:true}});
 assert.equal(queries.length,4);assert.ok(!queries.some(sql=>sql.includes("user_profiles")||sql.includes("provider_email")));
 assert.equal((await me("member",{"x-diamond-premium":"true"},"scope=premium-check")).entitlements.premium,false);
 assert.equal((await me("guest",{"x-diamond-premium":"true"},"scope=premium-check")).authenticated,false);
 assert.equal((await me("expired",{},"scope=premium-check")).authenticated,false);
 raw.prepare("DELETE FROM diamond_owner_premium_grants WHERE sub=?").run("owner-sub");
 assert.equal((await me("owner",{},"scope=premium-check")).entitlements.premium,false);
});
