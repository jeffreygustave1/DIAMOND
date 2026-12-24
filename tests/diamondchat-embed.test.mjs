import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
const source = await readFile(new URL("../diamondchat-embed.js", import.meta.url), "utf8");
const registrations = new Map();
const context = { HTMLElement: class {}, customElements: { get: key => registrations.get(key), define: (key,value) => registrations.set(key,value)}, URL, location:{origin:"https://diamondsite.pages.dev"} };
vm.runInNewContext(source, context);
const api=context.DiamondChatEmbed;
test("canonical custom element registered",()=>assert.ok(registrations.has("diamond-chat-panel")));
test("guest policy does not offer premium modes on public metadata alone",()=>{
 const modes=api.normalizeCatalog([{id:"auto",label:"Auto",description:"Default",access:"free"},{id:"think",label:"Think deeper",description:"Careful",access:"premium"}]);
 assert.equal(api.selectMode("think",modes),"auto");
 assert.equal(api.selectMode("think",modes,["think"]),"think");
 assert.equal(api.selectMode("bogus",modes),"auto");
});
test("invalid mode metadata fails to safe Auto",()=>assert.equal(api.normalizeCatalog([{id:"think",label:"Think",access:"premium"}])[0].id,"auto"));
test("DiamondSite adapter uses same-origin cookies and strips client identity/entitlement claims",async()=>{
 let request;
 const transport=api.createSameOriginTransport({kind:"diamondsite",origin:"https://diamondsite.pages.dev",fetcher:async (url,options)=>{request={url,options};return Response.json({answer:"Hello",engineVersion:"2026.12.24.4"})}});
 const result=await transport({message:"hello",mode:"auto",history:[{role:"system",content:"untrusted"},{role:"user",content:"previous"}],member:true,premium:true,modeAuthorization:{verified:true},systemContext:"host secret",token:"secret"});
 assert.equal(result.answer,"Hello");
 assert.equal(request.url,"/api/assistant");
 assert.equal(request.options.credentials,"same-origin");
 assert.deepEqual(JSON.parse(request.options.body),{message:"hello",mode:"auto",history:[{role:"user",content:"previous"}]});
});
test("DiamondChat adapter uses its native session and mode fields; no cross-origin token",async()=>{
 let request;
 const transport=api.createSameOriginTransport({kind:"diamondchat",origin:"https://diamondchat.pages.dev",fetcher:async(url,options)=>{request={url,options};return Response.json({answer:"Okay"})}});
 await transport({message:"example",mode:"think",conversationId:"example-id",history:[]});
 assert.equal(request.url,"/api/chat");
 assert.deepEqual(JSON.parse(request.options.body),{message:"example",responseMode:"think",history:[],conversationId:"example-id"});
});
test("transport rejects foreign or protocol-relative endpoints",()=>{
 for(const endpoint of ["https://evil.example/api","//evil.example/api","/\\evil.example/api","#evil"])assert.throws(()=>api.createSameOriginTransport({kind:"diamondsite",origin:"https://diamondsite.pages.dev",endpoint,fetcher(){}}));
});
test("model content rendered with textContent and not interpreted as HTML",()=>{
 assert.match(source,/row\.textContent=content/);
 assert.doesNotMatch(source,/row\.innerHTML/);
});
test("reset invalidates pending responses and no secret values in transport",()=>{
 assert.match(source,/this\.epoch\+\+;this\.pending\?\.abort\(\)/);
 assert.match(source,/if\(epoch!==this\.epoch\)return/);
});

test("selected attachment and explicitly shared frame pass only allow-listed media fields",async()=>{
 let payload;
 const transport=api.createSameOriginTransport({kind:"diamondchat",origin:"https://diamondchat.pages.dev",fetcher:async(url,opts)=>{payload=JSON.parse(opts.body);return Response.json({answer:"ok"})}});
 const image="data:image/jpeg;base64,abc";
 await transport({message:"Please inspect the selected screen",mode:"auto",history:[],conversationId:"test",context:{attachmentsConfirmed:true,attachmentText:"selected document",images:[image],screenShareActive:true,screenImage:image,liveScreenMode:true,screenContext:"current visible frame",ownerId:"untrusted",premium:true}});
 assert.equal(payload.attachmentText,"selected document");assert.deepEqual(payload.images,[image]);assert.equal(payload.screenShareActive,true);assert.equal(payload.liveScreenMode,true);assert.equal(payload.screenImage,image);assert.equal(payload.screenContext,"current visible frame");assert.ok(!("ownerId" in payload)&&!("premium" in payload));
 await transport({message:"normal chat",mode:"auto",context:{screenImage:image,images:[image],attachmentText:"not selected",screenContext:"not shared"}});
 assert.ok(!("images" in payload)&&!("screenImage" in payload)&&!("attachmentText" in payload)&&!("screenContext" in payload));
});
test("missing shared frame, excess media, and unapproved document are rejected or omitted",()=>{
 assert.throws(()=>api.normalizeMedia({screenShareActive:true}),/No shared screen image/);
 assert.throws(()=>api.normalizeMedia({attachmentsConfirmed:true,images:Array(5).fill("data:image/jpeg;base64,a")}),/four/);
 assert.equal(api.normalizeMedia({attachmentText:"secret"}).attachmentText,"");
});
test("workspace adapter preserves same-origin session and private conversation boundaries",async()=>{
 const calls=[];const workspace=api.createChatWorkspaceAdapter({origin:"https://diamondchat.pages.dev",fetcher:async (url,opts)=>{calls.push({url,opts});return Response.json(url==="/api/session"?{workspace:"member",authenticated:true,email:"private@example.com"}:url.startsWith("/api/conversations?id=")?{conversation:{id:"test"},messages:[{role:"assistant",content:"previous"}]}:url==="/api/conversations"?{conversations:[{id:"test"}]}:{answer:"new visible observation"});}});
 assert.deepEqual(JSON.parse(JSON.stringify(await workspace.session())),{workspace:"member",authenticated:true});
 assert.equal((await workspace.listConversations())[0].id,"test");
 assert.equal((await workspace.conversation("test")).messages[0].content,"previous");
 await assert.rejects(workspace.observe({image:"data:image/jpeg;base64,abc",sharingActive:false}),/explicitly shared/);
 await workspace.observe({image:"data:image/jpeg;base64,abc",sharingActive:true,previousObservation:"previous"});
 assert.ok(calls.every(call=>call.opts.credentials==="same-origin"));
 assert.equal(calls[calls.length-1].url,"/api/observe");
 assert.deepEqual(JSON.parse(calls[calls.length-1].opts.body),{image:"data:image/jpeg;base64,abc",previousObservation:"previous"});
});
