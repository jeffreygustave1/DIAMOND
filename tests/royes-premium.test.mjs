import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHmac} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {readPremiumMembership} from "../functions/api/_premium.js";
import {hashSecret} from "../functions/api/_auth.js";
import {onRequestPost as chat} from "../functions/api/chat.js";
import {onRequestPost as tasks,onRequestGet as taskGet} from "../functions/api/royes/tasks.js";
import {onRequestPost as worker} from "../functions/api/royes/worker.js";
import {onRequestPost as call} from "../functions/api/royes/call.js";
import {onRequestPost as commit} from "../functions/api/github/commit.js";
import {onRequestPost as profilePost,onRequestGet as profileGet} from "../functions/api/royes/profile.js";
import {onRequestPost as checkout} from "../functions/api/premium/checkout.js";
import {onRequestPost as webhook} from "../functions/api/premium/webhook.js";
import {encryptGithubToken} from "../functions/api/github/_shared.js";

const key="a".repeat(64),secret="s".repeat(48),token="g".repeat(43),cookie="diamond_guest="+token;
const JSON_HEADERS={"content-type":"application/json",origin:"https://diamondchat.test",cookie};
const req=(path,body,headers=JSON_HEADERS)=>new Request("https://diamondchat.test"+path,{method:"POST",headers,body:JSON.stringify(body)});
const get=(path)=>new Request("https://diamondchat.test"+path,{headers:{cookie}});
const requestWorker=headers=>new Request("https://diamondchat.test/api/royes/worker",{method:"POST",headers});
const schema=await readFile(new URL("../migrations/001_premium_royes.sql",import.meta.url),"utf8")+"\n"+await readFile(new URL("../migrations/002_premium_characters.sql",import.meta.url),"utf8");
async function fixture({premium=false}={}){
  const sql=new DatabaseSync(":memory:");
  sql.exec(schema);
  sql.exec("CREATE TABLE guest_sessions (token_hash TEXT PRIMARY KEY,owner_id TEXT,user_id TEXT,expires_at TEXT); CREATE TABLE github_connections (user_id TEXT PRIMARY KEY,github_id TEXT,login TEXT,encrypted_token TEXT,connected_at TEXT); CREATE TABLE github_commit_proposals (id TEXT PRIMARY KEY,user_id TEXT,repo TEXT,branch TEXT,base_sha TEXT,base_tree_sha TEXT,summary TEXT,commit_message TEXT,files_json TEXT,expires_at TEXT,created_at TEXT); CREATE TABLE conversations (id TEXT PRIMARY KEY,title TEXT,owner_id TEXT,created_at TEXT,updated_at TEXT); CREATE TABLE messages (id TEXT PRIMARY KEY,conversation_id TEXT,role TEXT,content TEXT,created_at TEXT)");
  sql.prepare("INSERT INTO guest_sessions VALUES (?,?,?,?)").run(await hashSecret(token),"user1","user1","2999-01-01T00:00:00.000Z");
  sql.prepare("INSERT INTO github_connections VALUES (?,?,?,?,?)").run("user1","42","owner",await encryptGithubToken("gho-test",key),"2026-01-01");
  if(premium)sql.prepare("INSERT INTO premium_entitlements(user_id,status,valid_until,provider,updated_at) VALUES (?,?,?,?,?)").run("user1","active","2999-01-01T00:00:00.000Z","manual_reviewed","2026-01-01");
  const DB={prepare(query){const statement=sql.prepare(query);let values=[];return {bind(...args){values=args;return this},async first(){return statement.get(...values)||null},async all(){return {results:statement.all(...values)}},async run(){return statement.run(...values)}}},async batch(stmts){sql.exec("BEGIN");try{const results=[];for(const stmt of stmts)results.push(await stmt.run());sql.exec("COMMIT");return results}catch(error){sql.exec("ROLLBACK");throw error}}};
  return {sql,env:{DB,GITHUB_CLIENT_ID:"client",GITHUB_CLIENT_SECRET:"secret",GITHUB_TOKEN_ENCRYPTION_KEY:key,ROYES_WORKER_SECRET:secret,ASSISTANT:{fetch:async()=>Response.json({answer:"Hello from the shared engine"})}}};
}
test("free Auto does not read an entitlement, and forged client premium flags do not enable modes",async()=>{
  let calls=0;
  const env={ASSISTANT:{fetch:async()=>{calls++;return Response.json({answer:"Auto works"})}}};
  const free=await chat({request:req("/api/chat",{message:"Hello",responseMode:"auto"}),env,data:{ownerId:"guest:test"}});
  assert.equal(free.status,200);assert.equal((await free.json()).mode,"auto");
  for(const mode of ["think","intelligent","fast","creative","precise"]){
    const response=await chat({request:req("/api/chat",{message:"Hello",responseMode:mode,premium:true,ownerId:"user1"}),env,data:{ownerId:"guest:test"}});
    assert.equal(response.status,403);assert.equal((await response.json()).code,"premium_required");
  }
  const royes=await chat({request:req("/api/chat",{message:"Hello",assistant:"royes"}),env,data:{ownerId:"guest:test"}});
  assert.equal(royes.status,403);assert.equal(calls,1);
});
test("premium lookup is fail-closed and rejects expired or inactive grants",async()=>{
  const {sql,env}=await fixture({premium:true});
  try{
    const active=await readPremiumMembership(env,{user_id:"user1"});assert.equal(active.plan,"premium");assert.equal(active.checkoutAvailable,false);assert.equal(active.voice,false);
    sql.exec("UPDATE premium_entitlements SET valid_until='2000-01-01'");
    assert.equal((await readPremiumMembership(env,{user_id:"user1"})).plan,"free");
    sql.exec("UPDATE premium_entitlements SET valid_until='2999-01-01',status='revoked'");
    assert.equal((await readPremiumMembership(env,{user_id:"user1"})).plan,"free");
    sql.exec("DROP TABLE premium_entitlements");
    assert.equal((await readPremiumMembership(env,{user_id:"user1"})).status,"unavailable");
  }finally{sql.close()}
});
test("active members can use premium mode and ROYCE through the direct shared engine",async()=>{
  const {sql,env}=await fixture({premium:true});let payload;
  try{
    env.ASSISTANT.fetch=async(_url,init)=>{payload=JSON.parse(init.body);return Response.json({answer:"ROYCE response"})};
    const result=await chat({request:req("/api/chat",{message:"Help me plan my week",responseMode:"precise",assistant:"royes"}),env,data:{ownerId:"user1"}});
    assert.equal(result.status,200);assert.equal((await result.json()).assistant,"royes");assert.equal(payload.mode,"precise");assert.match(payload.systemContext,/PUBLIC ASSISTANT NAME: You are ROYCE/);
  }finally{sql.close()}
});
test("voice is disabled without the private provider and never accepts an unauthenticated offer",async()=>{
  const {sql,env}=await fixture({premium:true});
  try{
    const noProvider=await call({request:req("/api/royes/call",{action:"start",offer:{type:"offer",sdp:"fake"}}),env});
    assert.equal(noProvider.status,503);
    let forwarded;
    env.ROYES_REALTIME={fetch:async(url,init)=>{if(url.endsWith("/profile"))return Response.json({defaultAvailable:true,founderConsentVerified:true});forwarded={url,body:JSON.parse(init.body)};return Response.json({sessionId:"testsession123456",answer:{type:"answer",sdp:"test-answer"}})}};
    const invalidOrigin=await call({request:req("/api/royes/call",{action:"start"},{...JSON_HEADERS,origin:"https://evil.test"}),env});assert.equal(invalidOrigin.status,403);assert.equal(forwarded,undefined);
    const good=await call({request:req("/api/royes/call",{action:"start",offer:{type:"offer",sdp:"test-offer"},memberId:"forged-user"}),env});
    assert.equal(good.status,200);assert.equal(forwarded.body.memberId,"user1");assert.equal(forwarded.url,"https://royes-realtime-internal/v1/session");
  }finally{sql.close()}
});
test("durable worker stores a scoped task, generates a reviewable proposal, and commits only after explicit approval",async()=>{
  const {sql,env}=await fixture({premium:true});const prior=globalThis.fetch;let writes=0;
  env.ROYES_VERIFY={fetch:async(_url,init)=>{const payload=JSON.parse(init.body);assert.equal(payload.scope,"repository-preset-tests");assert.equal(payload.files[0].path,"src/app.js");return Response.json({taskId:payload.taskId,proposalDigest:payload.proposalDigest,baseSha:payload.baseSha,status:"passed",summary:"Fixture tests passed"})}};
  env.ASSISTANT.fetch=async()=>Response.json({answer:JSON.stringify({summary:"Greeting update",commitMessage:"Update greeting",files:[{path:"src/app.js",action:"update",content:"export const greeting='Hello';"}]})});
  globalThis.fetch=async(input,options={})=>{
    const url=new URL(input),method=options.method||"GET";if(url.hostname!=="api.github.com")throw Error("Unexpected host");
    if(method==="POST"||method==="PATCH")writes++;
    const responses={"/repos/owner/repo":{permissions:{push:true}},"/repos/owner/repo/git/ref/heads/main":{object:{sha:"base"}},"/repos/owner/repo/git/commits/base":{tree:{sha:"tree"}},"/repos/owner/repo/contents/src/app.js":{type:"file",encoding:"base64",size:25,sha:"blob",content:Buffer.from("export const greeting='Hi';").toString("base64")},"/repos/owner/repo/git/blobs":{sha:"newblob"},"/repos/owner/repo/git/trees":{sha:"newtree"},"/repos/owner/repo/git/commits":{sha:"newcommit",html_url:"https://github.com/owner/repo/commit/newcommit"},"/repos/owner/repo/git/refs/heads/main":{ref:"refs/heads/main"}};
    if(!responses[url.pathname])throw Error("Unexpected path "+url.pathname);
    return Response.json(responses[url.pathname]);
  };
  try{
    const bad=await tasks({request:req("/api/royes/tasks",{repo:"owner/repo",branch:"main",goal:"Unsafe task request",paths:["../private"]}),env});assert.equal(bad.status,400);
    const queued=await tasks({request:req("/api/royes/tasks",{repo:"owner/repo",branch:"main",goal:"Update the greeting to Hello",paths:["src/app.js"]}),env});assert.equal(queued.status,201);
    const {id}=await queued.json();assert.equal(writes,0);
    assert.equal((await worker({request:requestWorker({authorization:"Bearer "+"x".repeat(48)}),env})).status,401);
    const result=await worker({request:requestWorker({authorization:"Bearer "+secret}),env});assert.equal(result.status,200);assert.equal((await result.json()).status,"review");assert.equal(writes,0);
    const review=await taskGet({request:get("/api/royes/tasks?id="+id),env});const {proposal,task}=await review.json();assert.equal(task.status,"review");assert.equal(task.test_status,"passed");assert.equal(proposal.files[0].path,"src/app.js");
    const bypass=await commit({request:req("/api/github/commit",{proposalId:proposal.proposalId}),env});assert.equal(bypass.status,409);assert.equal(writes,0);
    const missingConsent=await tasks({request:req("/api/royes/tasks",{action:"approve",id,proposalId:proposal.proposalId}),env});assert.equal(missingConsent.status,409);assert.equal(writes,0);
    const approved=await tasks({request:req("/api/royes/tasks",{action:"approve",id,proposalId:proposal.proposalId,approved:true}),env});assert.equal(approved.status,200);assert.equal((await approved.json()).status,"committed");assert.equal(writes,4);
    const final=await taskGet({request:get("/api/royes/tasks?id="+id),env});assert.equal((await final.json()).task.status,"committed");
    delete env.ROYES_VERIFY;
    const second=await tasks({request:req("/api/royes/tasks",{repo:"owner/repo",branch:"main",goal:"Draft a second greeting update",paths:["src/app.js"]}),env});const secondId=(await second.json()).id;
    await worker({request:requestWorker({authorization:"Bearer "+secret}),env});
    const secondReview=await (await taskGet({request:get("/api/royes/tasks?id="+secondId),env})).json();assert.equal(secondReview.task.test_status,"unavailable");
    const noTests=await tasks({request:req("/api/royes/tasks",{action:"approve",id:secondId,proposalId:secondReview.proposal.proposalId,approved:true}),env});assert.equal(noTests.status,409);assert.equal(writes,4);
  }finally{globalThis.fetch=prior;sql.close()}
});
test("homepage includes plan controls and explicit no-provider messaging",async()=>{
  const html=await readFile(new URL("../index.html",import.meta.url),"utf8"),ui=await readFile(new URL("../royes.js",import.meta.url),"utf8");
  assert.doesNotMatch(html,/id="royesOpen"|id="royesTop"|id="royesPanel"/);assert.match(ui,/signedIn&&membership\.plan==="premium"&&membership\.royes===true/);assert.match(ui,/id="diamondPremiumInfo"/);assert.match(ui,/if\(!hasRoyes\(\)\|\|\$\("royesPanel"\)\)return/);assert.match(html,/let selectedResponseMode="auto"/);assert.equal([...html.matchAll(/data-mode="[^"]+" data-premium/g)].length,5);
  assert.match(ui,/Premium subscriptions are not open for purchase yet/);assert.match(ui,/Review every selected change/);assert.match(ui,/navigator.mediaDevices.getUserMedia/);assert.match(ui,/https:\/\/diamondcloud\.pages\.dev\/diamond\.gif/);assert.match(ui,/aria-label="Close ROYCE workspace"/);
});

test("sandbox Checkout mapping, signed lifecycle webhook, duplicate and stale events, and production isolation",async()=>{
  const {sql,env}=await fixture();const origin="https://staging.diamondchat.pages.dev",headers={"content-type":"application/json",origin,cookie};
  const billingRequest=(path,body)=>new Request(origin+path,{method:"POST",headers,body:JSON.stringify(body)});
  const sendEvent=(event,{bad=false}={})=>{
    const raw=JSON.stringify(event),t=Math.floor(Date.now()/1000);
    const signature=bad?"a".repeat(64):createHmac("sha256",env.ROYES_BILLING_TEST_WEBHOOK_SECRET).update(t+"."+raw).digest("hex");
    return webhook({request:new Request(origin+"/api/premium/webhook",{method:"POST",headers:{"stripe-signature":"t="+t+",v1="+signature},body:raw}),env});
  };
  let mapping,resolutions=0,revoked=false;
  try{
    const disabled=await checkout({request:billingRequest("/api/premium/checkout",{}),env});assert.equal(disabled.status,503);
    Object.assign(env,{ROYES_BILLING_TEST_ENABLED:"true",ROYES_TEST_DB_ISOLATED:"true",ROYES_BILLING_TEST_ORIGIN:origin,ROYES_BILLING_TEST_PRICE:"price_Fixture",
      ROYES_BILLING_TEST_WEBHOOK_SECRET:"whsec_fixture_not_a_real_key",ROYES_BILLING_TEST:{fetch:async(url,init)=>{
        const body=JSON.parse(init.body);
        if(url.endsWith("/checkout")){mapping=body;return Response.json({livemode:false,sessionId:"cs_test_Fixture",url:"https://checkout.stripe.com/c/pay/cs_test_Fixture"})}
        resolutions++;return Response.json({livemode:false,priceId:"price_Fixture",intentId:mapping.intentId,sessionId:"cs_test_Fixture",
          subscriptionId:"sub_Fixture",status:"active",paid:true,paidThrough:"2999-01-01T00:00:00.000Z",risk:revoked?"blocked":"clear"})
      }}});
    const created=await checkout({request:billingRequest("/api/premium/checkout",{priceId:"price_Stolen",userId:"attacker"}),env});assert.equal(created.status,200);assert.equal((await created.json()).sandbox,true);
    assert.equal(mapping.priceId,"price_Fixture");assert.equal(mapping.mode,"subscription");assert.equal(sql.prepare("SELECT user_id FROM premium_checkout_intents WHERE id=?").get(mapping.intentId).user_id,"user1");
    assert.equal((await checkout({request:billingRequest("/api/premium/checkout",{}),env})).status,409);
    const first={id:"evt_Fixture",type:"checkout.session.completed",created:100,livemode:false,data:{object:{id:"cs_test_Fixture"}}};
    assert.equal((await sendEvent(first,{bad:true})).status,400);assert.equal(resolutions,0);
    assert.equal((await sendEvent({...first,livemode:true})).status,400);assert.equal(resolutions,0);
    assert.equal((await sendEvent(first)).status,200);assert.equal((await readPremiumMembership(env,{user_id:"user1"},Date.now(),origin)).plan,"premium");
    const duplicate=await sendEvent(first);assert.equal((await duplicate.json()).duplicate,true);assert.equal(resolutions,1);
    assert.equal((await readPremiumMembership({...env,ROYES_BILLING_TEST_ENABLED:"false"},{user_id:"user1"},Date.now(),"https://diamondchat.pages.dev")).plan,"free");
    assert.equal((await readPremiumMembership(env,{user_id:"user1"},Date.now(),"https://diamondchat.pages.dev")).plan,"free");
    revoked=true;assert.equal((await sendEvent({...first,id:"evt_Refund",type:"charge.refunded",created:102})).status,200);
    assert.equal((await readPremiumMembership(env,{user_id:"user1"},Date.now(),origin)).plan,"free");
    revoked=false;assert.equal((await sendEvent({...first,id:"evt_Old",created:101})).status,200);assert.equal((await readPremiumMembership(env,{user_id:"user1"},Date.now(),origin)).plan,"free");
  }finally{sql.close()}
});

test("ROYCE appearance is scoped to the member and explicit allowlisted natural-language customization",async()=>{
  const {sql,env}=await fixture({premium:true});
  try{
    const initial=await profileGet({request:get("/api/royes/profile"),env});const defaultIdentity=(await initial.json()).profile;assert.equal(defaultIdentity.hat,"none");assert.equal(defaultIdentity.assistantName,"ROYCE");assert.equal(defaultIdentity.pronouns,"he/him");
    const invalid=await profilePost({request:req("/api/royes/profile",{accessories:{hat:"<script>"}}),env});assert.equal(invalid.status,400);
    const r=await profilePost({request:req("/api/royes/profile",{userId:"other-user",action:"command",command:"ROYCE wear a cowboy hat"}),env});assert.equal(r.status,200);assert.equal((await r.json()).profile.hat,"cowboy");
    assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM royes_character_profiles WHERE user_id='other-user'").get().count,0);
    const chatChange=await chat({request:req("/api/chat",{message:"ROYCE remove your glasses",assistant:"royes"}),env,data:{ownerId:"user1"}});
    assert.equal(chatChange.status,200);assert.equal((await chatChange.json()).avatarProfile.glasses,"none");
    const saved=await profileGet({request:get("/api/royes/profile"),env});assert.equal((await saved.json()).profile.glasses,"none");
    const invalidIdentity=await profilePost({request:req("/api/royes/profile",{action:"preferences",preferences:{assistantName:"<script>"}}),env});assert.equal(invalidIdentity.status,400);
    const preference=await profilePost({request:req("/api/royes/profile",{action:"preferences",userId:"other-user",preferences:{assistantName:"Luna",pronouns:"they/them",overlayX:.32,overlayY:.58,overlayMinimized:true}}),env});assert.equal(preference.status,200);const profile=(await preference.json()).profile;assert.equal(profile.assistantName,"Luna");assert.equal(profile.pronouns,"they/them");assert.equal(profile.overlayX,.32);assert.equal(profile.overlayY,.58);assert.equal(profile.overlayMinimized,true);assert.equal(profile.glasses,"none");assert.equal(profile.hat,"cowboy");
    const invalidPos=await profilePost({request:req("/api/royes/profile",{action:"preferences",preferences:{overlayX:1.2}}),env});assert.equal(invalidPos.status,400);
    let selectedIdentity;env.ASSISTANT.fetch=async(_url,init)=>{selectedIdentity=JSON.parse(init.body).systemContext;return Response.json({answer:"Hello from your assistant"})};const personalized=await chat({request:req("/api/chat",{message:"Hello",assistant:"royes"}),env,data:{ownerId:"user1"}});assert.equal(personalized.status,200);assert.equal((await personalized.json()).assistantName,"Luna");assert.match(selectedIdentity,/"name":"Luna","pronouns":"they\/them"/);assert.match(selectedIdentity,/male by default \(he\/him\)/);
    const noVoice=await profilePost({request:req("/api/royes/profile",{action:"voice",voicePreference:"personal"}),env});assert.equal(noVoice.status,403);
    env.ROYES_VOICE_ENROLL_ORIGIN="https://enroll.example.test";
    let enrolled;
    env.ROYES_REALTIME={fetch:async(_url,init)=>{const body=JSON.parse(init.body);if(body.action==="status")return Response.json({enrollmentAvailable:true,personalAvailable:false});enrolled=body;return Response.json({url:"https://enroll.example.test/session"})}};
    const unconsented=await profilePost({request:req("/api/royes/profile",{action:"enroll_voice"}),env});assert.equal(unconsented.status,400);assert.equal(enrolled,undefined);
    const consented=await profilePost({request:req("/api/royes/profile",{action:"enroll_voice",confirmConsent:true,userId:"attacker"}),env});assert.equal(consented.status,200);assert.equal(enrolled.memberId,"user1");assert.equal(enrolled.consentScope,"member-own-voice");
  }finally{sql.close()}
});

test("both assistant characters are entitlement-gated and member-scoped, with separate profiles and verified persona",async()=>{
  const {sql,env}=await fixture({premium:true});
  const post=body=>profilePost({request:req("/api/royes/profile",body),env});
  try{
    const first=(await (await profileGet({request:get("/api/royes/profile"),env})).json()).profile;
    assert.equal(first.character,"royce");assert.equal(first.assistantName,"ROYCE");assert.equal(first.pronouns,"he/him");
    assert.equal((await post({action:"character",character:"other"})).status,400);
    let male=(await (await post({action:"preferences",character:"royce",preferences:{assistantName:"My Royce",pronouns:"he/him"}})).json()).profile;
    assert.equal(male.assistantName,"My Royce");
    let female=(await (await post({action:"character",character:"royes",userId:"other-user"})).json()).profile;
    assert.equal(female.character,"royes");assert.equal(female.assistantName,"ROYES");assert.equal(female.pronouns,"she/her");
    assert.equal((await post({action:"preferences",character:"royce",preferences:{assistantName:"Stale"}})).status,409);
    female=(await (await post({action:"preferences",character:"royes",preferences:{assistantName:"My Royes",pronouns:"they/them"}})).json()).profile;
    assert.equal(female.assistantName,"My Royes");
    const changed=(await (await post({action:"command",character:"royes",command:"ROYES wear a cowboy hat"})).json()).profile;assert.equal(changed.hat,"cowboy");
    let trusted;env.ASSISTANT.fetch=async(_url,init)=>{trusted=JSON.parse(init.body).systemContext;return Response.json({answer:"Hello"})};
    const reply=await chat({request:req("/api/chat",{message:"Hello",assistant:"royes",character:"royce"}),env,data:{ownerId:"user1"}});
    assert.equal(reply.status,200);assert.equal((await reply.json()).assistantCharacter,"royes");assert.match(trusted,/ROYES \(pronounced Royes\), female by default/);
    male=(await (await post({action:"character",character:"royce"})).json()).profile;
    assert.equal(male.assistantName,"My Royce");assert.equal(male.hat,"none");assert.equal(male.pronouns,"he/him");
    female=(await (await post({action:"character",character:"royes"})).json()).profile;assert.equal(female.hat,"cowboy");assert.equal(female.assistantName,"My Royes");
    assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM royes_character_selection WHERE user_id='other-user'").get().count,0);
    assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM royes_character_profiles WHERE user_id='other-user'").get().count,0);
    const unauth=await profilePost({request:req("/api/royes/profile",{action:"character",character:"royes"},{origin:"https://diamondchat.test","content-type":"application/json"}),env});assert.notEqual(unauth.status,200);
  }finally{sql.close()}
});
