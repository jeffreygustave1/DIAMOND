import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {onRequestGet as providersRequest} from "../functions/api/auth/providers.js";
import {onRequestGet as googleRequest} from "../functions/api/auth/google.js";
import {onRequestGet as appleRequest} from "../functions/api/auth/apple.js";
import {onRequestPost as phoneRequest} from "../functions/api/auth/phone.js";
import { onRequest } from "../functions/_middleware.js";
import { onRequestGet as sessionRequest } from "../functions/api/session.js";
import { onRequestPost as chatRequest } from "../functions/api/chat.js";

function sessionEnv(ownerId = "guest-owner") {
  return {
    DB: {
      prepare() {
        return {
          bind() { return this; },
          async first() { return ownerId ? { owner_id: ownerId } : null; }
        };
      }
    }
  };
}

function memberDatabase(connected=false) {
  const messageRoles=[];
  return {
    messageRoles,
    DB:{
      prepare(query){
        let values=[];
        return {
          bind(...args){values=args;return this;},
          async run(){
            if(query.includes("INSERT INTO messages"))messageRoles.push(values[2]);
            return {};
          },
          async all(){return {results:[]};},
          async first(){
            if(query.includes("FROM guest_sessions"))return {owner_id:"member-1",user_id:"member-1"};
            if(query.includes("FROM conversations"))return {id:values[0]};
            if(query.includes("FROM github_connections"))return connected?{login:"octocat"}:null;
            return null;
          }
        };
      }
    }
  };
}

function request(path, body = "{}", extraHeaders = {}) {
  return new Request("https://diamondchat.test" + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cookie": "diamond_guest=" + "a".repeat(43),
      ...extraHeaders
    },
    body
  });
}

test("research endpoint rejects requests without a workspace session", async () => {
  let continued = false;
  const response = await onRequest({
    request: new Request("https://diamondchat.test/api/research", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{}"
    }),
    env: sessionEnv(),
    next: async () => { continued = true; return new Response("unexpected"); }
  });
  assert.equal(response.status, 401);
  assert.equal(continued, false);
  assert.ok(response.headers.get("x-request-id"));
});

test("research endpoint rejects oversized declared bodies", async () => {
  let continued = false;
  const response = await onRequest({
    request: request("/api/research", "{}", { "content-length": String(16 * 1024 + 1) }),
    env: sessionEnv(),
    next: async () => { continued = true; return new Response("unexpected"); }
  });
  assert.equal(response.status, 413);
  assert.equal(continued, false);
});

test("research endpoint passes bounded authenticated requests with no-store and request ID", async () => {
  const response = await onRequest({
    request: request("/api/research", JSON.stringify({ query: "bounded query" })),
    env: sessionEnv(),
    next: async () => new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } })
  });
  assert.equal(response.status, 200);
  assert.ok(response.headers.get("x-request-id"));
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { ok: true });
});

test("chat endpoint rejects unauthenticated malformed requests before JSON parsing", async () => {
  let continued = false;
  const response = await onRequest({
    request: new Request("https://diamondchat.test/api/chat", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{not json"
    }),
    env: sessionEnv(),
    next: async () => { continued = true; return new Response("unexpected"); }
  });
  assert.equal(response.status, 401);
  assert.equal(continued, false);
});

test("chat endpoint rejects oversized media payloads before handler execution", async () => {
  let continued = false;
  const response = await onRequest({
    request: request("/api/chat", "{}", { "content-length": String(20 * 1024 * 1024 + 1) }),
    env: sessionEnv(),
    next: async () => { continued = true; return new Response("unexpected"); }
  });
  assert.equal(response.status, 413);
  assert.equal(continued, false);
});

test("chat endpoint passes bounded authenticated requests with no-store and request ID", async () => {
  const data = {};
  const response = await onRequest({
    request: request("/api/chat", JSON.stringify({ message: "hello" })),
    env: sessionEnv(),
    data,
    next: async () => new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } })
  });
  assert.equal(response.status, 200);
  assert.equal(data.ownerId, "guest-owner");
  assert.ok(response.headers.get("x-request-id"));
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { ok: true });
});

test("GitHub proposal requests are bounded before model work", async () => {
  let continued=false;
  const response=await onRequest({
    request:request("/api/github/proposals","x".repeat(32*1024+1)),
    env:sessionEnv(),
    next:async()=>{continued=true;return new Response("unexpected")}
  });
  assert.equal(response.status,413);
  assert.equal(continued,false);
});

test("chat endpoint passes guest requests through when D1 quota is exhausted", async () => {
  const env = {
    DB: {
      prepare() {
        return {
          bind() { return this; },
          async first() { throw new Error("D1_ERROR: account has exceeded D1's free tier daily row read limit"); }
        };
      }
    }
  };
  const response = await onRequest({
    request: request("/api/chat"),
    env,
    next: async () => new Response("unexpected")
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "unexpected");
});

test("workspace startup creates an ephemeral guest session when D1 quota is exhausted", async () => {
  const response = await sessionRequest({
    request: new Request("https://diamondchat.test/api/session"),
    env: {
      DB: {
        prepare() {
          return {
            bind() { return this; },
            async run() { throw new Error("D1_ERROR: exceeded free tier daily row read limit"); }
          };
        }
      }
    }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.workspace, "guest");
  assert.equal(body.authenticated, false);
  assert.ok(response.headers.get("set-cookie"));
});

test("request guard leaves unrelated routes unchanged", async () => {
  let continued = false;
  const response = await onRequest({
    request: new Request("https://diamondchat.test/api/conversations", { method: "POST", body: "{}" }),
    env: {},
    next: async () => { continued = true; return new Response("ok"); }
  });
  assert.equal(response.status, 200);
  assert.equal(continued, true);
});

test("research endpoint enforces its limit when Content-Length is absent", async () => {
  let continued = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(16 * 1024 + 1));
      controller.close();
    }
  });
  const streamed = new Request("https://diamondchat.test/api/research", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cookie": "diamond_guest=" + "a".repeat(43)
    },
    body: stream,
    duplex: "half"
  });
  const response = await onRequest({
    request: streamed,
    env: sessionEnv(),
    next: async () => { continued = true; return new Response("unexpected"); }
  });
  assert.equal(response.status, 413);
  assert.equal(continued, false);
});

test("guest chat works without D1 storage", async () => {
  let assistantCalls=0;
  const env={
    ASSISTANT:{fetch:async()=>{assistantCalls++;return new Response(JSON.stringify({answer:"Guest answer"}),{status:200,headers:{"content-type":"application/json"}})}}
  };
  const response=await chatRequest({
    request:new Request("https://diamondchat.test/api/chat",{method:"POST",headers:{"content-type":"application/json","cookie":"diamond_guest="+ "a".repeat(43)},body:JSON.stringify({message:"Hello",history:[],responseMode:"think"})}),
    env,
    data:{ownerId:"guest:test"}
  });
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.answer,"Guest answer");
  assert.equal(body.workspace,"guest");
  assert.equal(assistantCalls,1);
});

test("chat answers the exact guest and unconfigured GitHub capability question without Worker deployment", async () => {
  let assistantCalls=0;
  const env={
    ASSISTANT:{fetch:async(_url,requestOptions)=>{
      assistantCalls++;
      return new Response(JSON.stringify({answer:"Open the GitHub coding panel to prepare a reviewed proposal."}),{headers:{"content-type":"application/json"}});
    }}
  };
  const response=await chatRequest({
    request:request("/api/chat",JSON.stringify({message:"My Question: before we start, are u able to commit codes through github directly?",history:[]})),
    env,
    data:{ownerId:"guest:test"}
  });
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.workspace,"guest");
  assert.match(body.answer,/Guest workspace/i);
  assert.match(body.answer,/member-only/i);
  assert.match(body.answer,/deployment is not configured/i);
  assert.match(body.answer,/GITHUB_CLIENT_ID.*GITHUB_CLIENT_SECRET.*GITHUB_TOKEN_ENCRYPTION_KEY/);
  assert.match(body.answer,/Cloudflare Pages Settings > Variables and Secrets/i);
  assert.match(body.answer,/explicitly approving/i);
  assert.doesNotMatch(body.answer,/I don't have the capability to directly commit code to GitHub or perform any GitHub actions/i);
  assert.equal(assistantCalls,0);
});

test("chat forwards the verified member GitHub connection state", async () => {
  let assistantRequest;
  const database=memberDatabase(true);
  const env={
    ...database,
    GITHUB_CLIENT_ID:"client",
    GITHUB_CLIENT_SECRET:"secret",
    GITHUB_TOKEN_ENCRYPTION_KEY:"a".repeat(64),
    ASSISTANT:{fetch:async(_url,requestOptions)=>{
      assistantRequest=JSON.parse(requestOptions.body);
      return new Response(JSON.stringify({answer:"Member answer"}),{headers:{"content-type":"application/json"}});
    }}
  };
  const response=await chatRequest({
    request:request("/api/chat",JSON.stringify({message:"How does the GitHub coding panel work?",conversationId:"conversation-1",history:[]})),
    env,
    data:{ownerId:"member-1"}
  });
  assert.equal(response.status,200);
  assert.deepEqual(assistantRequest.githubCapabilityStatus,{workspace:"member",configured:true,connection:"connected"});
  assert.deepEqual(database.messageRoles,["user","assistant"]);
});

test("Pages capability answers preserve member message persistence", async () => {
  let assistantCalls=0;
  const database=memberDatabase(true);
  const env={
    ...database,
    GITHUB_CLIENT_ID:"client",
    GITHUB_CLIENT_SECRET:"secret",
    GITHUB_TOKEN_ENCRYPTION_KEY:"a".repeat(64),
    ASSISTANT:{fetch:async()=>{assistantCalls++;return new Response("unexpected");}}
  };
  const response=await chatRequest({
    request:request("/api/chat",JSON.stringify({message:"Can you commit code to GitHub?",conversationId:"conversation-1",history:[]})),
    env,
    data:{ownerId:"member-1"}
  });
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.workspace,"member");
  assert.match(body.answer,/Yes—I can help prepare GitHub code changes/);
  assert.match(body.answer,/explicitly approve the proposed commit/);
  assert.deepEqual(database.messageRoles,["user","assistant"]);
  assert.equal(assistantCalls,0);
});

test("homepage exposes provider choices, defaults to Auto and locks guest modes", async () => {
  const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
  assert.match(html,/googleSignIn/);
  assert.match(html,/appleSignIn/);
  assert.match(html,/phoneSignIn/);
  assert.match(html,/dc-response-mode/);
  assert.match(html,/let selectedResponseMode="auto"/);
  assert.match(html,/data-member-mode type="button" disabled aria-disabled="true"/);
  assert.match(html,/refreshModeAccess\(\)/);
  assert.match(html,/responseMode:selectedResponseMode/);
  assert.match(html,/pointerdown/);
  assert.match(html,/placePanel/);
  assert.match(html,/liveScreenMode:!!screenImage&&liveScreenMode/);
  assert.match(html,/repeatedObservation/);
  assert.match(html,/hasMeaningfulFrameChange/);
  assert.match(html,/providerStatus/);
  assert.match(html,/GitHub coding agent/);
  assert.match(html,/review and approval/);
  assert.match(html,/Approve and commit/);
  assert.match(html,/githubProposalId/);
  const inlineScript=html.match(/<script>\s*([\s\S]*?)<\/script>/);
  assert.ok(inlineScript);
  assert.doesNotThrow(()=>new Function(inlineScript[1]));
});

test("external sign-in controls report missing provider setup instead of pretending to work", async () => {
  const response=await providersRequest({env:{}});
  assert.deepEqual(await response.json(),{accountStorage:false,providers:{google:false,apple:false,phone:false,diamond:false,email:false}});
  const unavailableStorage=await providersRequest({env:{GOOGLE_CLIENT_ID:"google-client",GOOGLE_CLIENT_SECRET:"secret",APPLE_CLIENT_ID:"apple-client",APPLE_TEAM_ID:"team",APPLE_KEY_ID:"key",APPLE_PRIVATE_KEY:"private",TWILIO_ACCOUNT_SID:"account",TWILIO_AUTH_TOKEN:"secret",TWILIO_VERIFY_SERVICE_SID:"service"}});
  assert.deepEqual(await unavailableStorage.json(),{accountStorage:false,providers:{google:false,apple:false,phone:false,diamond:false,email:false}});
  const configured=await providersRequest({env:{DB:{},GOOGLE_CLIENT_ID:"google-client",GOOGLE_CLIENT_SECRET:"secret",APPLE_CLIENT_ID:"apple-client",APPLE_TEAM_ID:"team",APPLE_KEY_ID:"key",APPLE_PRIVATE_KEY:"private",TWILIO_ACCOUNT_SID:"account",TWILIO_AUTH_TOKEN:"secret",TWILIO_VERIFY_SERVICE_SID:"service"}});
  assert.deepEqual(await configured.json(),{accountStorage:true,providers:{google:true,apple:true,phone:true,diamond:true,email:true}});
  const google=await googleRequest({request:new Request("https://diamondchat.test/api/auth/google"),env:{}});
  const apple=await appleRequest({request:new Request("https://diamondchat.test/api/auth/apple"),env:{}});
  const phone=await phoneRequest({request:new Request("https://diamondchat.test/api/auth/phone",{method:"POST",headers:{"Origin":"https://diamondchat.test","content-type":"application/json"},body:"{}"}),env:{}});
  assert.equal(google.status,503);
  assert.equal(apple.status,503);
  assert.equal(phone.status,503);
});

test("phone sign-in does not start a paid verification when account storage is unavailable", async () => {
  const response=await phoneRequest({
    request:new Request("https://diamondchat.test/api/auth/phone",{method:"POST",headers:{"Origin":"https://diamondchat.test","content-type":"application/json"},body:JSON.stringify({action:"send",phone:"+14155552671"})}),
    env:{TWILIO_ACCOUNT_SID:"account",TWILIO_AUTH_TOKEN:"secret",TWILIO_VERIFY_SERVICE_SID:"service"}
  });
  assert.equal(response.status,503);
  assert.match((await response.json()).error,/Account storage is unavailable/);
});

test("configured Google and Apple sign-in start with provider redirects and protected state cookies", async () => {
  const google=await googleRequest({request:new Request("https://diamondchat.test/api/auth/google"),env:{GOOGLE_CLIENT_ID:"google-client",GOOGLE_CLIENT_SECRET:"secret"}});
  const apple=await appleRequest({request:new Request("https://diamondchat.test/api/auth/apple"),env:{APPLE_CLIENT_ID:"apple-client",APPLE_TEAM_ID:"team",APPLE_KEY_ID:"key",APPLE_PRIVATE_KEY:"private"}});
  assert.equal(google.status,302);
  assert.match(google.headers.get("location"),/^https:\/\/accounts\.google\.com\//);
  assert.match(google.headers.get("set-cookie"),/HttpOnly; Secure; SameSite=Lax/);
  assert.equal(apple.status,302);
  assert.match(apple.headers.get("location"),/^https:\/\/appleid\.apple\.com\//);
  assert.match(apple.headers.get("set-cookie"),/HttpOnly; Secure; SameSite=None/);
});

test("guest advanced mode requests normalize to Auto before shared inference, including forged membership fields",async()=>{
  const calls=[];
  const env={ASSISTANT:{fetch:async(_url,options)=>{calls.push(JSON.parse(options.body).mode);return Response.json({answer:"Free Auto answer"})}}};
  for(const mode of ["think","intelligent","fast","creative","precise"]){
    const response=await chatRequest({request:request("/api/chat",JSON.stringify({message:"hello",responseMode:mode,member:true,premium:true,ownerId:"forged-user"})),env,data:{ownerId:"guest:test"}});
    assert.equal(response.status,200);const body=await response.json();assert.equal(body.workspace,"guest");assert.equal(body.mode,"auto");assert.equal(body.modeRestricted,true);
  }
  assert.deepEqual(calls,Array(5).fill("auto"));
});
test("existing verified members retain advanced modes until paid-tier launch",async()=>{
  const database=memberDatabase();let forwarded;
  const env={...database,ASSISTANT:{fetch:async(_url,options)=>{forwarded=JSON.parse(options.body).mode;return Response.json({answer:"Member answer"})}}};
  const result=await chatRequest({request:request("/api/chat",JSON.stringify({message:"hello",responseMode:"precise"})),env,data:{ownerId:"member-1"}});
  assert.equal(result.status,200);const body=await result.json();assert.equal(body.workspace,"member");assert.equal(body.mode,"precise");assert.equal(body.modeRestricted,false);assert.equal(forwarded,"precise");
});
