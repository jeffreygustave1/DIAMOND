import test from "node:test";
import assert from "node:assert/strict";
import worker from "../workers/diamond-core/worker.js";
const query="100 Public Example St, Houston, TX";
const matches=[{label:"100 Public Example St, Houston, TX",lat:29.76,lon:-95.36}];
const result={query,status:"resolved",provider:"us-census",matches};
const request=(message=query,siteAddressResult=result,{url="https://diamond-core-internal/ask",host="diamondsite",requestClass="site-address-map",extra={}}={})=>new Request(url,{method:"POST",headers:{"content-type":"application/json","x-diamond-host-context":host},body:JSON.stringify({message,mode:"auto",requestClass,siteAddressResult,...extra})});
test("verified US Census street-address result answers user's location intent without model or fake rooftop precision",async()=>{
  let calls=0;const env={AI:{run:async()=>{calls++;throw Error("unexpected model")}}};
  for(const message of [query,"Where is "+query+"?","Find "+query]){
    const r=await worker.fetch(request(message),env);assert.equal(r.status,200);const d=await r.json();
    assert.match(d.answer,/100 Public Example St/);assert.match(d.answer,/Open the approximate location in Maps/);
    assert.match(d.answer,/https:\/\/www\.openstreetmap\.org\//);assert.match(d.answer,/not confirmed rooftop/);
    assert.equal(d.engine,"diamond-core");
  }
  assert.equal(calls,0);
});
test("verified address ambiguity, no match and provider unavailable are useful without inventing results",async()=>{
  const env={AI:{run:async()=>{throw Error("unexpected model")}}};
  for(const [status,places,expected] of [
    ["ambiguous",[matches[0],{label:"100 Public Example St, Dallas, TX",lat:32.78,lon:-96.8}],/more than one possible/],
    ["not-found",[],/doesn't mean|does not mean/],
    ["unavailable",[],/temporarily unavailable/]
  ]){
    const res=await worker.fetch(request(query,{...result,status,matches:places}),env);
    assert.equal(res.status,200);assert.match((await res.json()).answer,expected);
  }
});
test("untrusted, mismatched or malformed map results fail closed and never dispatch inference",async()=>{
  let calls=0;const env={AI:{run:async()=>{calls++;return{response:"fixture model"}}}};
  for(const req of [request(query,result,{host:"diamond-lounge"}),request(query,result,{url:"https://public.test/ask"}),request("different question",result),request(query,{...result,provider:"unverified"}),request(query,{...result,matches:[{...matches[0],lat:200}]}),request(query,{...result,matches:[]}),request(query,null)]){
    const res=await worker.fetch(req,env);assert.equal(res.status,422);assert.equal((await res.json()).errorCode,"ADDRESS_RESULT_REQUIRED");
  }
  assert.equal(calls,0);
  const regular=await worker.fetch(request(query,result,{requestClass:null}),env);assert.equal(regular.status,200);assert.equal((await regular.json()).answer,"fixture model");assert.equal(calls,1);
});
test("general-purpose address request without verified map data retains natural prompt and no fabricated capability",async()=>{
  const calls=[];const r=await worker.fetch(new Request("https://core.test/ask",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:query,mode:"auto"})}),{AI:{run:async(model,opts)=>{calls.push(opts);return{response:"I need live map evidence to confirm the location."}}}});
  assert.equal(r.status,200);assert.equal(calls.length,1);assert.match(calls[0].messages[0].content,/LOCATION REQUESTS/);assert.match(calls[0].messages[0].content,/do not guess a matching building, coordinates, route or travel time/);assert.equal(calls[0].messages.at(-1).content,query);assert.ok(calls[0].max_tokens>=1000);
});