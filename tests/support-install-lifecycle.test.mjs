import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {hashSecret} from "../functions/api/_auth.js";
import {onRequest as ownerApi} from "../functions/api/support-sites.js";
import {onRequest as widgetApi} from "../functions/api/support-widget.js";
import {verifyQuota} from "../functions/api/_support-site.js";
const origin="https://diamondchat.pages.dev", siteOrigin="https://fixture.example.com";
function adapter(db){return {prepare(sql){return {args:[],bind(...args){this.args=args;return this},async first(){return db.prepare(sql).get(...this.args)||null},async all(){return {results:db.prepare(sql).all(...this.args)}},async run(){return {meta:{changes:db.prepare(sql).run(...this.args).changes}}}}}}}
test("actual isolated SQLite schema: explicit D1 binding, owner registration, DNS proof, scoped visitor and revocation",async t=>{
 const idDb=new DatabaseSync(":memory:"),supportDb=new DatabaseSync(":memory:");t.after(()=>{idDb.close();supportDb.close()});idDb.exec("CREATE TABLE guest_sessions(token_hash TEXT PRIMARY KEY,owner_id TEXT,user_id TEXT,expires_at TEXT)");supportDb.exec(readFileSync(new URL("../migrations/diamond-support-sites.sql",import.meta.url),"utf8"));
 const tokens={a:"a".repeat(43),b:"b".repeat(43),guest:"g".repeat(43)};for(const [who,token] of Object.entries(tokens))idDb.prepare("INSERT INTO guest_sessions VALUES (?,?,?,?)").run(await hashSecret(token),who,who==="guest"?null:who,"2099-01-01T00:00:00Z");
 const db=adapter(idDb),separate=adapter(supportDb);let coreCalls=0;const env={SUPPORT_WIDGET_ENABLED:"yes",DB:db,SUPPORT_DB:separate,ASSISTANT:{fetch:async()=>{coreCalls++;return Response.json({answer:"1"})}}};
 function own(who,body,envOverride=env,o=origin){return ownerApi({env:envOverride,request:new Request(origin+"/api/support-sites",{method:body?"POST":"GET",headers:{Origin:o,Cookie:"diamond_guest="+(tokens[who]||"z".repeat(43)),"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})})})}
 function visit(id,o,body){return widgetApi({env,request:new Request(origin+"/api/support-widget?site="+id,{method:"POST",headers:{Origin:o,"content-type":"application/json"},body:JSON.stringify(body)})})}
 assert.equal((await own("a",null,{...env,SUPPORT_DB:db})).status,503);assert.equal((await own("a",null,{...env,SUPPORT_WIDGET_ENABLED:"no"})).status,503);assert.equal((await own("guest",null)).status,401);
 const register={action:"register",kind:"support",origin:siteOrigin,name:"Fixture website",faq:[{q:"Hours?",a:"9–5"}],placement:"top-left"};assert.equal((await own("a",register,env,"https://foreign.example.com")).status,403);
 const reg=await own("a",register);assert.equal(reg.status,201);const {id,challenge}=await reg.json();assert.ok(id&&challenge);
 assert.equal((await own("b",{action:"verify",id})).status,404);assert.deepEqual((await (await own("b",null)).json()).sites,[]);
 assert.equal((await visit(id,siteOrigin,{action:"config"})).status,403);
 const savedFetch=globalThis.fetch;let dnsCalls=0;globalThis.fetch=async url=>{dnsCalls++;assert.equal(new URL(url).origin,"https://cloudflare-dns.com");assert.equal(new URL(url).searchParams.get("name"),"_diamondchat-support.fixture.example.com");return Response.json({Status:0,Answer:[{type:16,name:"_diamondchat-support.fixture.example.com.",data:'"diamondchat-support='+((dnsCalls===1)?"wrong":challenge)+'"'}]})};t.after(()=>{globalThis.fetch=savedFetch});
 assert.equal((await own("a",{action:"verify",id})).status,409);assert.equal((await visit(id,siteOrigin,{action:"config"})).status,403);assert.equal((await own("a",{action:"verify",id})).status,200);assert.equal(dnsCalls,2);
 let cfg=await visit(id,siteOrigin,{action:"config"});assert.equal(cfg.status,200);const c=await cfg.json();assert.equal(c.placement,"top-left");assert.ok(!JSON.stringify(c).includes(challenge));assert.equal(cfg.headers.get("Access-Control-Allow-Origin"),siteOrigin);assert.equal((await visit(id,"https://foreign.example.com",{action:"config"})).status,403);
 const r=await visit(id,siteOrigin,{action:"ask",question:"Hours?"});assert.equal(r.status,200);assert.deepEqual(await r.json(),{answer:"9–5",matched:true});assert.equal(coreCalls,1);
 assert.equal((await own("b",{action:"disable",id})).status,404);assert.equal((await own("a",{action:"placement",id,placement:"bottom-right"})).status,200);cfg=await visit(id,siteOrigin,{action:"config"});assert.equal((await cfg.json()).placement,"bottom-right");assert.equal((await own("a",{action:"disable",id})).status,200);assert.equal((await visit(id,siteOrigin,{action:"config"})).status,403);
 for(let i=0;i<6;i++)assert.ok(await verifyQuota(separate,"a"));assert.equal(await verifyQuota(separate,"a"),false);assert.equal((await own("a",{action:"verify",id})).status,429);assert.equal(dnsCalls,2);
 assert.equal(idDb.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='support_sites'").get().n,0);assert.equal(supportDb.prepare("SELECT COUNT(*) AS n FROM support_sites").get().n,1);
});
