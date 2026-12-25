
import test from "node:test";
import assert from "node:assert/strict";
import worker,{clipHistoryTurn,runModelWithDeadline} from "../workers/diamond-core/worker.js";
test("long history preserves late corrections and flags omitted middle rather than silently dropping the latest constraint",async()=>{
 const prior="Original plan: create a small weather app using JavaScript. "+("Detailed requirements and background. ".repeat(250))+" Final correction: use Python only and do not add paid APIs.";
 const current="Please make the final version.";
 let called=0;
 const response=await worker.fetch(new Request("https://core.test/ask",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:current,mode:"auto",history:[{role:"user",content:prior},{role:"assistant",content:"I understand your correction."},{role:"user",content:current}]})}),{AI:{run:async(model,opts)=>{called++;const sent=opts.messages.find(x=>x.role==="user");assert.ok(sent.content.length<=6000);assert.match(sent.content,/Original plan/);assert.match(sent.content,/Final correction: use Python only/);assert.match(sent.content,/Middle of earlier message omitted/);assert.match(opts.messages[0].content,/most recent explicit correction overrides/);assert.equal(opts.messages.filter(x=>x.content===current).length,1);return {response:"Here is the Python version."}}}});
 assert.equal(response.status,200);assert.equal(called,1);assert.equal((await response.json()).answer,"Here is the Python version.");
 assert.equal(clipHistoryTurn("short"),"short");assert.equal(clipHistoryTurn("x",0),"");
});
test("explicit provider output-limit stop informs the user, without extra model calls",async()=>{
 let calls=0;const env={AI:{run:async()=>{calls++;return{choices:[{message:{role:"assistant",content:"Partial answer"},finish_reason:"length"}]}}}};
 const answer=await runModelWithDeadline(env,"mock",{},null,2000);
 assert.match(answer,/Partial answer/);assert.match(answer,/reached the output limit/);assert.equal(calls,1);
 const complete=await runModelWithDeadline({AI:{run:async()=>({response:"Complete answer",finish_reason:"stop"})}},"mock",{},null,2000);
 assert.equal(complete,"Complete answer");
});
