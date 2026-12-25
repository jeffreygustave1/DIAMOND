import assert from "node:assert/strict";
import test from "node:test";
import {DatabaseSync} from "node:sqlite";
import {onRequestPost as connect} from "../functions/api/auth/diamond.js";
import {onRequestPost as login} from "../functions/api/auth/login.js";
import {onRequestPost as register} from "../functions/api/auth/register.js";
import {onRequestGet as me} from "../functions/api/auth/me.js";
import {hashSecret,createGuestSession} from "../functions/api/_auth.js";
import {passwordHash,EXTERNAL_CREDENTIAL_PREFIX} from "../functions/api/auth/_shared.js";
const origin="https://diamondchat.pages.dev";
const verified="https://diamondbot.pages.dev/claims/diamond_account_verified",device="https://diamondbot.pages.dev/claims/diamond_device_verified";
const fixtureTokenA="fixtureA".repeat(8),fixtureTokenB="fixtureB".repeat(8);
const tokenProfiles=new Map([[fixtureTokenA,{sub:"fixture-immutable-a",preferred_username:"fixture-a",[verified]:true,[device]:true}],[fixtureTokenB,{sub:"fixture-immutable-b",preferred_username:"fixture-b",[verified]:true,[device]:true}]]);
function fixture(){
 const raw=new DatabaseSync(":memory:");
 raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE UNIQUE,password_hash TEXT NOT NULL,password_salt TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE guest_sessions(token_hash TEXT PRIMARY KEY,owner_id TEXT NOT NULL,created_at TEXT NOT NULL,expires_at TEXT NOT NULL,user_id TEXT);
 CREATE TABLE conversations(id TEXT PRIMARY KEY,title TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,owner_id TEXT);
 CREATE TABLE library_items(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,title TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE auth_attempts(attempt_key TEXT PRIMARY KEY,count INTEGER NOT NULL,window_started_at TEXT NOT NULL);
 CREATE TABLE diamond_identity_links(sub TEXT PRIMARY KEY NOT NULL,user_id TEXT NOT NULL UNIQUE,diamond_id TEXT NOT NULL,linked_at TEXT NOT NULL);`);
 let failSession=false;
 const prepare=(sql,args=[])=>{const s=raw.prepare(sql);return {sql,bind(...values){return prepare(sql,values)},first(){return s.get(...args)??null},run(){return {meta:{changes:Number(s.run(...args).changes)}}}}};
 const DB={prepare,batch(statements){raw.exec("BEGIN IMMEDIATE");try{
  const results=statements.map(stmt=>{if(failSession&&stmt.sql.includes("INSERT INTO guest_sessions"))throw Error("synthetic session write failure");return stmt.run()});
  raw.exec("COMMIT");return results;
 }catch(error){raw.exec("ROLLBACK");throw error;}}};
 const req=(path,body,cookie="")=>new Request(origin+path,{method:body?"POST":"GET",headers:{origin,"content-type":"application/json",cookie},...(body?{body:JSON.stringify(body)}:{})});
 return {raw,env:{DB},req,setFailSession:v=>failSession=v};
}
const cookieOf=response=>response.headers.get("set-cookie")?.split(";")[0]||"";
async function issuer(action){
 const original=globalThis.fetch;globalThis.fetch=async(url,options)=>{
  assert.equal(url,"https://diamondcloud.pages.dev/identity/userinfo");assert.equal(options.redirect,"manual");
  const profile=tokenProfiles.get(options.headers.authorization.replace(/^Bearer /,""));return profile?Response.json(profile):new Response(null,{status:401});
 };
 try{await action()}finally{globalThis.fetch=original;}
}
test("verified first signup and concurrent/repeated same-ID sign-in use one locked account, no PBKDF2",async()=>{
 const f=fixture(),original=crypto.subtle.deriveBits;
 crypto.subtle.deriveBits=async()=>{throw Error("PBKDF2 unavailable in restricted runtime")};
 try{await issuer(async()=>{
  const calls=await Promise.all([connect({request:f.req("/api/auth/diamond",{accessToken:fixtureTokenA}),env:f.env}),connect({request:f.req("/api/auth/diamond",{accessToken:fixtureTokenA}),env:f.env})]);
  for(const r of calls){assert.equal(r.status,200);assert.equal((await r.json()).authenticated,true);assert.match(cookieOf(r),/^diamond_guest=/);}
  const row=f.raw.prepare("SELECT * FROM users").get();assert.ok(row.password_hash.startsWith(EXTERNAL_CREDENTIAL_PREFIX));assert.match(row.password_salt,/^[a-f0-9]{32}$/);
  assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM users").get().n,1);
  assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM diamond_identity_links").get().n,1);
  assert.equal((await (await me({request:f.req("/api/auth/me",null,cookieOf(calls[0])),env:f.env})).json()).diamondId,"fixture-a");
  const third=await connect({request:f.req("/api/auth/diamond",{accessToken:fixtureTokenA},cookieOf(calls[0])),env:f.env});
  assert.equal(third.status,200);assert.equal(f.raw.prepare("SELECT user_id FROM diamond_identity_links").get().user_id,row.id);
  const blocked=await login({request:f.req("/api/auth/login",{email:row.email,password:"anything"}),env:f.env});assert.equal(blocked.status,401);
  const signup=await register({request:f.req("/api/auth/register",{email:row.email,password:"synthetic-password"}),env:f.env});assert.equal(signup.status,400);
 });}finally{crypto.subtle.deriveBits=original;f.raw.close();}
});
test("guest workspace moves atomically once; failed new session cannot consume guest history",async()=>{
 const f=fixture(),guest=await createGuestSession(f.env),cookie="diamond_guest="+guest.token,stamp=new Date().toISOString();
 f.raw.prepare("INSERT INTO conversations VALUES(?,?,?,?,?)").run("c","Fixture",stamp,stamp,guest.ownerId);
 f.raw.prepare("INSERT INTO library_items VALUES(?,?,?,?,?,?)").run("l",guest.ownerId,"Fixture","Synthetic",stamp,stamp);
 await issuer(async()=>{
  f.setFailSession(true);
  const failed=await connect({request:f.req("/api/auth/diamond",{accessToken:fixtureTokenA},cookie),env:f.env});
  assert.equal(failed.status,500);assert.equal(f.raw.prepare("SELECT owner_id FROM conversations").get().owner_id,guest.ownerId);
  assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM guest_sessions WHERE owner_id=?").get(guest.ownerId).n,1);
  f.setFailSession(false);
  const [a,b]=await Promise.all([connect({request:f.req("/api/auth/diamond",{accessToken:fixtureTokenA},cookie),env:f.env}),connect({request:f.req("/api/auth/diamond",{accessToken:fixtureTokenB},cookie),env:f.env})]);
  assert.equal(a.status,200);assert.equal(b.status,200);
  const owner=f.raw.prepare("SELECT owner_id FROM conversations").get().owner_id;
  assert.equal(f.raw.prepare("SELECT owner_id FROM library_items").get().owner_id,owner);
  assert.ok(f.raw.prepare("SELECT 1 FROM diamond_identity_links WHERE user_id=?").get(owner));
  assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM guest_sessions WHERE owner_id=?").get(guest.ownerId).n,0);
 });f.raw.close();
});
test("preexisting local password account keeps credentials and stable history; conflicting subject cannot merge",async()=>{
 const f=fixture(),stamp=new Date().toISOString(),credential=await passwordHash("genuine-local-password");
 f.raw.prepare("INSERT INTO users VALUES(?,?,?,?,?,?)").run("local-fixture","member@example.net",credential.hash,credential.salt,stamp,stamp);
 const logged=await login({request:f.req("/api/auth/login",{email:"member@example.net",password:"genuine-local-password"}),env:f.env});assert.equal(logged.status,200);
 await issuer(async()=>{
  const linked=await connect({request:f.req("/api/auth/diamond",{accessToken:fixtureTokenA},cookieOf(logged)),env:f.env});assert.equal(linked.status,200);
  assert.equal(f.raw.prepare("SELECT user_id FROM diamond_identity_links").get().user_id,"local-fixture");
  const existing=f.raw.prepare("SELECT password_hash,password_salt FROM users WHERE id='local-fixture'").get();assert.deepEqual({...existing},{password_hash:credential.hash,password_salt:credential.salt});
  const conflict=await connect({request:f.req("/api/auth/diamond",{accessToken:fixtureTokenB},cookieOf(linked)),env:f.env});assert.equal(conflict.status,409);
  assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM users").get().n,1);
 });f.raw.close();
});
test("unlinked password-enabled reserved synthetic account cannot be claimed by new identity",async()=>{
 const f=fixture(),stamp=new Date().toISOString(),email=`diamond-${(await hashSecret("fixture-immutable-a")).slice(0,48)}@identity.invalid`;
 f.raw.prepare("INSERT INTO users VALUES(?,?,?,?,?,?)").run("unsafe-orphan",email,"legacy-hash","legacy-salt",stamp,stamp);
 await issuer(async()=>{
  const result=await connect({request:f.req("/api/auth/diamond",{accessToken:fixtureTokenA}),env:f.env});
  assert.equal(result.status,409);assert.equal(result.headers.get("set-cookie"),null);
  assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM diamond_identity_links").get().n,0);
  // Existing verified link from older deployment is retained, never re-created.
  f.raw.prepare("INSERT INTO diamond_identity_links VALUES(?,?,?,?)").run("fixture-immutable-a","unsafe-orphan","fixture-a",stamp);
  const returning=await connect({request:f.req("/api/auth/diamond",{accessToken:fixtureTokenA}),env:f.env});assert.equal(returning.status,200);
  assert.equal(f.raw.prepare("SELECT user_id FROM diamond_identity_links").get().user_id,"unsafe-orphan");
 });f.raw.close();
});
