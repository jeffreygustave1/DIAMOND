import test from "node:test";
import assert from "node:assert/strict";
import {planMediaAssignment,handleMediaAssignment} from "../workers/diamond-core/worker.js";
const original=(id,src,duration)=>({kind:"original3d",id,title:id,rights:{authorization:"owner-original",music:"silent-original",evidence:"Verified original video-only source"},parts:[{duration,srcs:[src]}]});
const approved={schemaVersion:1,original3d:[original("the-sealed-letter","/assets/ai-cinema/sealed-letter/preview.mp4",6),original("the-hidden-mark","/assets/ai-cinema/sealed-letter/continuation.mp4",8)],photoreal:[],modern:[]};
const available=approved.original3d.map(x=>x.id);
test("owner originals select only exact locally verified two-title sequence and stop",()=>{
 const d=planMediaAssignment(approved,available,123);
 assert.equal(d.engine,"diamond-core");assert.equal(d.checkedAt,123);assert.equal(d.generation,false);assert.equal(d.modelCalls,false);assert.equal(d.mediaFetch,false);
 assert.deepEqual(d.channels.original3d.sequence,available);
 assert.equal(d.channels.original3d.durationSeconds,14);
 assert.equal(d.channels.original3d.next["the-sealed-letter"],"the-hidden-mark");
 assert.equal(d.channels.original3d.next["the-hidden-mark"],null);
 assert.equal(d.channels.photoreal.status,"awaiting-approved-media");assert.equal(d.channels.modern.status,"awaiting-approved-media");
 assert.deepEqual(planMediaAssignment(approved,[],123).channels.original3d.sequence,[]);
});
test("cannot substitute external videos, arbitrary original path, fake duration or rights",()=>{
 const d=structuredClone(approved);d.original3d[0].parts[0].srcs=["https://www.youtube.com/watch?v=foo"];d.original3d[1].parts[0].duration=7;
 d.photoreal=[{kind:"photoreal",id:"external",title:"External",parts:[{duration:100,srcs:["https://www.youtube.com/watch?v=bar"]}],rights:{authorization:"verified-file",music:"verified-music-free",evidence:"x"}},
 {kind:"photoreal",id:"unapproved",title:"Unapproved",parts:[{duration:40,srcs:["/assets/ai-cinema/x.mp4"]}]},
 {kind:"photoreal",id:"reviewed",title:"Reviewed",parts:[{duration:40,srcs:["/assets/ai-cinema/reviewed.mp4"]}],rights:{authorization:"verified-file",music:"verified-music-free",evidence:"Owner-approved authorized silent file"}},
 {kind:"photoreal",id:"repeat",title:"Repeat",parts:[{duration:40,srcs:["/assets/ai-cinema/reviewed.mp4"]}],rights:{authorization:"verified-file",music:"verified-music-free",evidence:"Owner-approved"}}];
 const plan=planMediaAssignment(d,available);
 assert.deepEqual(plan.channels.original3d.sequence,[]);
 assert.deepEqual(plan.channels.photoreal.sequence,["reviewed"]);
 assert.equal(plan.channels.photoreal.audit.rejected,3);
});
test("trusted internal route only and no browser-supplied fields",async()=>{
 const make=(url,body)=>new Request(url,{method:"POST",body:JSON.stringify(body),headers:{"content-type":"application/json"}});
 const body={host:"diamondsite",catalog:approved,availableOriginals:available};
 assert.equal((await handleMediaAssignment(make("https://diamond-core-internal/media-assignment",body))).status,200);
 assert.equal((await handleMediaAssignment(make("https://public.example/media-assignment",body))).status,403);
 assert.equal((await handleMediaAssignment(make("https://diamond-core-internal/media-assignment?url=evil",body))).status,403);
 assert.equal((await handleMediaAssignment(make("https://diamond-core-internal/media-assignment",{...body,url:"https://example.com"}))).status,400);
 assert.equal((await handleMediaAssignment(make("https://diamond-core-internal/media-assignment",{...body,catalog:{...approved,photoreal:"bad"}}))).status,400);
});
