import assert from "node:assert/strict";
import test from "node:test";
import { onRequestPost } from "../functions/api/auth/diamond.js";

const origin = "https://diamondchat.pages.dev";
const makeRequest = (accessToken = "x".repeat(40), source = origin) => new Request(origin + "/api/auth/diamond", {
  method: "POST",
  headers: { origin: source, "content-type": "application/json" },
  body: JSON.stringify({ accessToken }),
});
const accountVerified="https://diamondbot.pages.dev/claims/diamond_account_verified",deviceVerified="https://diamondbot.pages.dev/claims/diamond_device_verified";
const validProfile = { [accountVerified]:true, sub: "test-identity", preferred_username: "test-member" };
const noRead = { DB: { prepare() { assert.fail("Should not touch DB for rejected/unavailable identity verification"); } } };

async function mockedFetch(implementation, action) {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = implementation;
    return await action();
  } finally {
    globalThis.fetch = original;
  }
}

test("DIAMOND userinfo outages and rate limits are temporary failures rather than invalid credentials", async () => {
  for (const status of [429, 500, 502, 503, 504]) {
    await mockedFetch(async () => new Response("internal provider detail", { status }), async () => {
      const response = await onRequestPost({ request: makeRequest(), env: noRead });
      assert.equal(response.status, 503);
      assert.match((await response.json()).error, /temporarily unavailable/);
      assert.equal(response.headers.get("cache-control"), "no-store");
    });
  }
});

test("DIAMOND issuer network errors and malformed success responses are temporary", async () => {
  for (const implementation of [
    async () => { throw new TypeError("Network details."); },
    async () => new Response("not json"),
    async () => Response.json(null),
  ]) {
    await mockedFetch(implementation, async () => {
      const response = await onRequestPost({ request: makeRequest(), env: noRead });
      assert.equal(response.status, 503);
      assert.match((await response.json()).error, /temporarily unavailable/);
    });
  }
});

test("DIAMOND still rejects unverified credentials and invalid claims without touching storage", async () => {
  for (const implementation of [
    async () => new Response(null, { status: 401 }),
    async () => new Response(null, { status: 403 }),
    async () => Response.json({ sub: "", preferred_username: "test-member" }),
    async () => Response.json({ sub: "test-identity", preferred_username: "!" }),
  ]) {
    await mockedFetch(implementation, async () => {
      const response = await onRequestPost({ request: makeRequest(), env: noRead });
      assert.equal(response.status, 401);
      assert.match((await response.json()).error, /verify|valid DIAMOND ID/);
    });
  }
});

test("DIAMOND rejects wrong origin and malformed token before provider verification", async () => {
  await mockedFetch(async () => assert.fail("Provider should not be called"), async () => {
    assert.equal((await onRequestPost({ request: makeRequest("x".repeat(40), "https://other.invalid"), env: noRead })).status, 403);
    assert.equal((await onRequestPost({ request: makeRequest("bad"), env: noRead })).status, 400);
  });
});

test("DIAMOND account storage read exhaustion returns 503 with midnight UTC retry information", async () => {
  const env = { DB: { prepare() { throw new Error("D1_ERROR: Your account has exceeded D1's free tier daily row read limit."); } } };
  await mockedFetch(async () => Response.json(validProfile), async () => {
    const response = await onRequestPost({ request: makeRequest(), env });
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.match(result.error, /daily capacity/);
    assert.ok(new Date(result.retryAt).getTime() > Date.now());
    assert.match(result.retryAt, /T00:00:00\.000Z$/);
    assert.ok(Number(response.headers.get("retry-after")) > 0);
    assert.equal(response.headers.get("set-cookie"), null);
  });
});

test("DIAMOND unexpected storage failure and link constraints retain existing safe status codes", async () => {
  for (const [message, status] of [["database failed", 500], ["UNIQUE constraint failed", 409]]) {
    const env = { DB: { prepare() { throw new Error(message); } } };
    await mockedFetch(async () => Response.json(validProfile), async () => {
      const response = await onRequestPost({ request: makeRequest(), env });
      assert.equal(response.status, status);
      assert.equal(response.headers.get("set-cookie"), null);
    });
  }
});

test("authenticated issuer profile without verified account keeps DiamondChat temporary with no storage/link",async()=>{
 for(const patch of [{}, {[accountVerified]:false,[deviceVerified]:false},{[deviceVerified]:true}]){
  const profile={sub:"native-fixture",preferred_username:"native-member",...patch};
  await mockedFetch(async()=>Response.json(profile),async()=>{
   const response=await onRequestPost({request:makeRequest(),env:noRead});
   const body=await response.json();
   assert.equal(response.status,200);assert.equal(body.authenticated,false);assert.equal(body.accountVerified,false);assert.equal(body.memory,"temporary");
   assert.match(response.headers.get("set-cookie"),/Max-Age=0/);
  });
 }
 for(const patch of [{[accountVerified]:"true"},{[accountVerified]:false,[deviceVerified]:true}]){
  await mockedFetch(async()=>Response.json({sub:"fixture",preferred_username:"member-fixture",...patch}),async()=>{
   assert.equal((await onRequestPost({request:makeRequest(),env:noRead})).status,401);
  });
 }
});

test("verified native profile with no email links stable member storage without guest leakage", async()=>{
 const {DatabaseSync}=await import("node:sqlite");
 const raw=new DatabaseSync(":memory:");
 raw.exec("CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT UNIQUE,password_hash TEXT,password_salt TEXT,created_at TEXT,updated_at TEXT);CREATE TABLE guest_sessions(token_hash TEXT PRIMARY KEY,owner_id TEXT,user_id TEXT,created_at TEXT,expires_at TEXT);CREATE TABLE conversations(owner_id TEXT);CREATE TABLE library_items(owner_id TEXT);");
 const DB={prepare(sql){return {run:async()=>({success:true,meta:raw.prepare(sql).run()}),bind(...args){const stmt=raw.prepare(sql);return{first:async()=>stmt.get(...args)||null,run:async()=>({success:true,meta:stmt.run(...args)})};}};},async batch(stmts){raw.exec("BEGIN");try{const result=[];for(const stmt of stmts)result.push(await stmt.run());raw.exec("COMMIT");return result;}catch(e){raw.exec("ROLLBACK");throw e;}}};
 const profile={sub:"native-immutable-fixture",preferred_username:"native-member",[accountVerified]:true,[deviceVerified]:true};
 await mockedFetch(async()=>Response.json(profile),async()=>{
  const first=await onRequestPost({request:makeRequest(),env:{DB}});assert.equal(first.status,200);const value=await first.json();assert.equal(value.authenticated,true);assert.equal(value.accountVerified,true);assert.equal(value.deviceVerified,true);
  const local=raw.prepare("SELECT user_id FROM diamond_identity_links").get().user_id;
  assert.ok(local);assert.match(raw.prepare("SELECT email FROM users").get().email,/@identity.invalid$/);
  const second=await onRequestPost({request:makeRequest(),env:{DB}});assert.equal(second.status,200);
  assert.equal(raw.prepare("SELECT user_id FROM diamond_identity_links").get().user_id,local);
  assert.equal(raw.prepare("SELECT count(*) AS n FROM users").get().n,1);
  assert.equal(raw.prepare("SELECT count(*) AS n FROM guest_sessions WHERE user_id=?").get(local).n,2);
 });
 raw.close();
});

test("canonical UserInfo refuses redirects without forwarding bearer credentials",async()=>{
 let calls=0;
 await mockedFetch(async(url,options)=>{calls++;assert.equal(url,"https://diamondcloud.pages.dev/identity/userinfo");assert.equal(options.redirect,"manual");return new Response(null,{status:302,headers:{location:"https://unexpected.example.invalid/"}});},async()=>{
  const result=await onRequestPost({request:makeRequest(),env:noRead});assert.equal(result.status,401);assert.equal(result.headers.get("set-cookie"),null);
 });
 assert.equal(calls,1);
});
