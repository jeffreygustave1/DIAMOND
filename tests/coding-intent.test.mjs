import test from "node:test";
import assert from "node:assert/strict";
import worker,{codingIntent,runModelWithDeadline} from "../workers/diamond-core/worker.js";
function request(message,history=[],mode="auto"){return new Request("https://core.test/ask",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message,history,mode})});}
async function capture(message,history=[],mode="auto"){let calls=[];const r=await worker.fetch(request(message,history,mode),{AI:{run:async(model,options)=>{calls.push({model,options});return{response:"Fixture code reply"}}}});assert.equal(r.status,200);assert.equal(calls.length,1);return calls[0];}
test("complete Roblox house request selects Studio Command Bar and gives edit-mode safe build guidance",async()=>{
 const q="Build a full modern accessible two-story Florida luxury house for Suncoast County RP in Roblox Studio. Give me the complete Command Bar script, furnished and accessible interior with doors.";
 const route=codingIntent(q);assert.deepEqual(route,{kind:"roblox",placement:"command-bar",full:true});
 const {options}=await capture(q);assert.equal(options.max_tokens,2600);assert.ok(options.temperature<=.18);
 const system=options.messages[0].content;for(const pattern of [/complete, paste-ready implementation/,/Luau/,/EDIT mode/,/Command Bar and Output/,/avoid deleting Workspace/,/created model\/part count/,/runtime Scripts/,/no LocalPlayer-only code/i,/untested unless execution evidence/])assert.match(system,pattern);
 assert.equal(options.messages.at(-1).content,q);
});
test("failed prior Command Bar attempt retains execution environment and asks for full replacement",async()=>{
 const prior=[{role:"user",content:"Write Roblox Studio Command Bar Luau code to build an accessible modern house."},{role:"assistant",content:"Try a small model."}];
 const message="It produced no house. Give me the complete replacement script.";
 const route=codingIntent(message,prior);assert.equal(route.placement,"command-bar");assert.equal(route.full,true);
 const {options}=await capture(message,prior);assert.equal(options.max_tokens,2600);assert.match(options.messages[0].content,/complete corrected replacement/);assert.match(options.messages[0].content,/EDIT mode/);assert.equal(options.messages.at(-1).content,message);
});
test("correctly distinguishes client, server, module, and noncoding Roblox talk",async()=>{
 for(const [q,target,text] of [["Write a Roblox LocalScript in StarterPlayerScripts for the camera","client",/LocalPlayer is only valid in client context/],["Create a Roblox server Script in ServerScriptService","server",/validate client input/],["Create a Roblox ModuleScript for reusable house utilities","module",/separate require call/]]){
  assert.equal(codingIntent(q).placement,target);assert.match((await capture(q)).options.messages[0].content,text);
 }
 assert.equal(codingIntent("I played Roblox yesterday"),null);
 assert.equal(codingIntent("What is the weather?"),null);
 assert.equal((await capture("What is the weather?")).options.max_tokens,1400);
 assert.equal((await capture("Write a complete Python function for parsing CSV")).options.max_tokens,2600);
 assert.equal((await capture("Write a Python function for parsing CSV",[],"fast")).options.max_tokens,420);
});
test("fenced literal analysis keys are preserved, real private reasoning still hidden",async()=>{
 const fence="\x60\x60\x60";
 const code=fence+"yaml\nanalysis: literal-config-value\nreasoning: another-key\n"+fence;
 const actual=await runModelWithDeadline({AI:{run:async()=>({response:code})}},"mock",{},null,1000);assert.equal(actual,code);
 const hidden="Analysis: PRIVATE\n"+fence+"text\nPRIVATE INNER\n"+fence+"\nFinal answer:\n"+code;
 const clean=await runModelWithDeadline({AI:{run:async()=>({response:hidden})}},"mock",{},null,1000);assert.equal(clean,code);assert.doesNotMatch(clean,/PRIVATE/);
});
