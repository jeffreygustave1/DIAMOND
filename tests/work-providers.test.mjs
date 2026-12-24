import test from "node:test";import assert from "node:assert/strict";
import {getWorkCapabilities,resolveWorkPlan,inspectDiamondCloud,createCloudOperatorAdapter,createCloudBuildApprovalAdapter,isCloudInspectionRequest,formatCloudInspection} from "../functions/_work-providers.js";
import {onRequestGet,onRequestPost} from "../functions/api/work.js";
test("only registered actions; builds are plans, not execution",()=>{assert.throws(()=>resolveWorkPlan({action:"arbitrary-shell"}));assert.throws(()=>resolveWorkPlan({action:"cloud.builds",projectId:"../escape"}));const p=resolveWorkPlan({action:"cloud.queue-build",projectId:"diamondsite",sourceRevision:"a".repeat(40),approved:true});assert.equal(p.status,"planned");assert.equal(p.approvalRequired,true);assert.equal(p.durableExecution,false);assert.equal(getWorkCapabilities().length,6);});
test("public DIAMOND Cloud read-only inspection pins requests to two known routes",async()=>{const calls=[];const result=await inspectDiamondCloud(async(url,init)=>{calls.push({url,init});return Response.json(url.endsWith("/health")?{status:"preview",phase:"foundation",secret:"never return"}:{product:"DIAMOND Cloud",status:"foundation-preview",capabilities:[{id:"engine",name:"Engine",status:"foundation"}],safety:{productionWriteOperations:false},secret:"never return"});});assert.deepEqual(calls.map(c=>c.url),["https://diamondcloud.pages.dev/api/health","https://diamondcloud.pages.dev/api/platform"]);assert.ok(calls.every(c=>c.init.method==="GET"&&c.init.redirect==="error"));assert.equal(result.platform.status,"foundation-preview");assert.equal(JSON.stringify(result).includes("never return"),false);});
test("Cloud operator requires server-verified per-member connection and fixed scoped URLs",async()=>{const calls=[];const binding={fetch:async(url,init)=>{calls.push({url,init});return Response.json({projects:[{id:"own-project"}]});}};const adapter=createCloudOperatorAdapter({binding,resolveMemberCredential:async owner=>({owner,verified:true,role:"member",token:"member-provider-token"})});await assert.rejects(adapter.listProjects({}),/Verified member/);await assert.rejects(()=>createCloudOperatorAdapter({binding,resolveMemberCredential:async()=>({owner:"other",verified:true,role:"member",token:"other"})}).listProjects({user_id:"member"}),/identity/);await adapter.listProjects({user_id:"member"});await adapter.listBuilds({user_id:"member"},"own-project");assert.equal(calls.length,2);assert.equal(calls[0].url,"https://diamondcloud-internal/v1/projects?limit=50&offset=0");assert.equal(calls[1].url,"https://diamondcloud-internal/v1/projects/own-project/builds");assert.ok(calls.every(c=>c.init.method==="GET"&&c.init.headers.Authorization==="Bearer member-provider-token"));});
const url="https://diamondchat.pages.dev/api/work";
const env={DB:{prepare(){return{bind(){return{first:async()=>({user_id:"member",owner_id:"member"})}}}}}};
const memberHeaders={Origin:"https://diamondchat.pages.dev",Cookie:"diamond_guest="+"a".repeat(43)};
test("guest and cross-origin requests cannot plan work",async()=>{assert.equal((await onRequestGet({request:new Request(url),env})).status,401);assert.equal((await onRequestPost({request:new Request(url,{method:"POST",headers:{...memberHeaders,Origin:"https://other.test"},body:"{}"}),env})).status,403);});
test("verified member gets read-only plan and unapproved writes remain blocked",async()=>{const request=body=>new Request(url,{method:"POST",headers:memberHeaders,body:JSON.stringify(body)});let r=await onRequestPost({request:request({operation:"plan",action:"cloud.inspect"}),env});assert.equal(r.status,200);assert.equal((await r.json()).plan.execution,"available-read-only");r=await onRequestPost({request:request({operation:"execute",action:"cloud.queue-build",projectId:"diamondsite",approved:true}),env});assert.equal(r.status,409);assert.equal((await r.json()).plan.approvalRequired,true);});

test("assistant only dispatches explicit read-only DiamondCloud requests",()=>{assert.equal(isCloudInspectionRequest("Check DIAMONDCloud health"),true);assert.equal(isCloudInspectionRequest("Is Diamond Cloud independent yet?"),true);assert.equal(isCloudInspectionRequest("Deploy DiamondCloud now"),false);assert.equal(isCloudInspectionRequest("What is DiamondCloud?"),false);assert.match(formatCloudInspection(null),/No provider action was executed/);});

test("member chat invokes real registered inspection adapter and reports provider observation, not fake completion",async()=>{
 const {onRequestPost:chat}=await import("../functions/api/chat.js");
 const original=globalThis.fetch;const calls=[];
 globalThis.fetch=async(url,init)=>{calls.push({url,init});return Response.json(String(url).endsWith("/health")?{status:"preview",phase:"foundation"}:{product:"DIAMOND Cloud",status:"foundation-preview",capabilities:[],safety:{productionWriteOperations:false}});};
 try {
  const request=new Request("https://diamondchat.pages.dev/api/chat",{method:"POST",headers:memberHeaders,body:JSON.stringify({message:"Check DIAMONDCloud health",responseMode:"auto",expectedWorkspace:"member"})});
  const env={DB:{prepare(sql){if(!sql.includes("guest_sessions"))throw Error("D1_ERROR: row read limit");return {bind(){return{first:async()=>({user_id:"member",owner_id:"member"})}}}}}};
  const response=await chat({request,env,data:{ownerId:"member"}});const body=await response.json();
  assert.equal(response.status,200);assert.equal(body.workspace,"member");assert.equal(body.workResult.execution,"read-only-completed");assert.match(body.answer,/foundation-preview/);assert.match(body.answer,/not proof/);assert.equal(calls.length,2);
  const guestRequest=new Request("https://diamondchat.pages.dev/api/chat",{method:"POST",body:JSON.stringify({message:"Check DIAMONDCloud health",responseMode:"auto"})});
  const guest=await chat({request:guestRequest,env:{},data:{ownerId:"guest:fixture"}});
  assert.equal(guest.status,200);assert.match((await guest.json()).answer,/Sign in/);assert.equal(calls.length,2);
 }finally{globalThis.fetch=original;}
});

test("approved Cloud build intent requires verified ownership, exact revision, durable digest and atomic once-only claim",async()=>{
 const member={user_id:"member"},revision="a".repeat(40),calls=[],ledger=new Set(),outcomes=[];
 let approval=null;
 const binding={fetch:async(url,init)=>{calls.push({url,init});return init.method==="GET"?Response.json({projects:[{id:"owned",repository:{branch:"main"}}]}):Response.json({execution:"queued-not-started",build:{id:"job-1",project_id:"owned",source_revision:revision,source_ref:"main",status:"queued"}},{status:202});}};
 const adapter=createCloudBuildApprovalAdapter({binding,resolveMemberCredential:async owner=>({owner,verified:true,role:"member",token:"fixture"}),readApprovedProposal:async()=>approval,claimApprovedExecution:async ({approvalId})=>{if(ledger.has(approvalId))return{claimed:false};ledger.add(approvalId);return{claimed:true}},recordOutcome:async value=>outcomes.push(value)});
 await assert.rejects(adapter.prepare(member,{projectId:"not-owned",sourceRef:"main",sourceRevision:revision}),/not visible/);
 await assert.rejects(adapter.prepare(member,{projectId:"owned",sourceRef:"main"}),/exact commit/);
 const prepared=await adapter.prepare(member,{projectId:"owned",sourceRef:"main",sourceRevision:revision});
 await assert.rejects(adapter.enqueueApproved(member,"approval-1"),/No matching/);
 approval={approvalId:"approval-1",memberId:"member",approved:true,approvedAt:"2026-12-24T00:00:00Z",proposal:prepared.proposal,digest:"tampered"};
 await assert.rejects(adapter.enqueueApproved(member,"approval-1"),/changed/);
 approval.digest=prepared.digest;
 const result=await adapter.enqueueApproved(member,"approval-1");
 assert.equal(result.execution,"queued-not-started");assert.equal(result.jobId,"job-1");assert.equal(outcomes.length,1);
 const retry=await adapter.enqueueApproved(member,"approval-1");assert.equal(retry.execution,"not-dispatched");
 assert.equal(calls.filter(x=>x.init.method==="POST").length,1);
 assert.deepEqual(JSON.parse(calls.find(x=>x.init.method==="POST").init.body),{sourceRef:"main",sourceRevision:revision});
});
test("uncertain provider POST is recorded for reconciliation and never retried",async()=>{
 let approval=null,claimed=false,posts=0,record;
 const adapter=createCloudBuildApprovalAdapter({binding:{fetch:async(url,init)=>{if(init.method==="POST"){posts++;throw Error("timeout after write");}return Response.json({projects:[{id:"owned",repository:{branch:"main"}}]});}},resolveMemberCredential:async owner=>({owner,verified:true,role:"member",token:"fixture"}),readApprovedProposal:async()=>approval,claimApprovedExecution:async()=>{if(claimed)return{claimed:false};claimed=true;return{claimed:true}},recordOutcome:async x=>{record=x;}});
 const member={user_id:"member"},p=await adapter.prepare(member,{projectId:"owned",sourceRef:"main",sourceRevision:"b".repeat(40)});
 approval={approvalId:"one",memberId:"member",approved:true,approvedAt:"now",proposal:p.proposal,digest:p.digest};
 assert.equal((await adapter.enqueueApproved(member,"one")).status,"reconciliation-required");
 assert.equal(record.outcome.execution,"unknown");assert.equal((await adapter.enqueueApproved(member,"one")).execution,"not-dispatched");assert.equal(posts,1);
});
