import test from 'node:test';import assert from 'node:assert/strict';
import {createChatBFF,ORIGIN,CALLBACK} from '../draft/shared-account/chat-bff.mjs';
import {ISSUER} from '../draft/shared-account/issuer-verifier.mjs';
const t=1800000000,client='BHmD7n2Hj6lutrs6rDHs9p8TIQTmGWx3',enc=new TextEncoder();
const b64=a=>Buffer.from(a).toString('base64url');
const sha=async v=>b64(await crypto.subtle.digest('SHA-256',enc.encode(v)));
const token='synthetic_access_token_1234567890';
async function fixture(){
 const key=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);const pub={...await crypto.subtle.exportKey('jwk',key.publicKey),kid:'test',alg:'EdDSA',use:'sig'};
 const pending=new Map(),links=new Map(),ownerLinks=new Map(),history=new Map([['oldOwner',['existing private history']]]),local={value:null},flags={approval:null,denyBudget:false,sub:'subject-A',claims:{},profileSub:null},calls=[],params={};let minted=0;
 // This synthetic store implements the required atomic transaction semantics without external access.
 const store={
  startBudget:async()=>!flags.denyBudget,localSession:async()=>local.value,
  consumeLinkApproval:async()=>{const a=flags.approval;flags.approval=null;return a},
  putPending:async(row,old)=>{if(old)pending.delete(old);pending.set(row.tokenHash,row)},
  consumePending:async(k,s,time)=>{let row=pending.get(k);if(!row||row.stateHash!==s||row.expiresAt<=time)return null;pending.delete(k);return row},
  finishIdentity:async ({issuer,sub,diamondId,local:current,pending:p})=>{
   assert.equal(issuer,ISSUER);assert.equal(diamondId,'example_id');
   const k=issuer+'\u0000'+sub,existing=links.get(k);
   let owner;
   if(p.intent==='link'){
    owner=current.ownerId;
    if((existing&&existing!==owner)||(ownerLinks.has(owner)&&ownerLinks.get(owner)!==k))return null;
   }else{if(current)return null;owner=existing||('owner-'+(++minted))}
   links.set(k,owner);ownerLinks.set(owner,k);
   return {cookie:'__Host-chat=opaque-member-'+owner+'; Path=/; Secure; HttpOnly; SameSite=Lax'};
  }
 };
 const fetchImpl=async (url,o)=>{
  calls.push(url);assert.ok([ISSUER+'/oauth2/token',ISSUER+'/jwks',ISSUER+'/oauth2/userinfo'].includes(url));assert.equal(o.redirect,'error');
  if(url.endsWith('/token')){
   assert.equal(o.body.get('redirect_uri'),CALLBACK);assert.equal(o.body.get('client_id'),client);assert.equal(await sha(o.body.get('code_verifier')),params.challenge);
   const header=b64(JSON.stringify({alg:'EdDSA',kid:'test'}));
   const claims=b64(JSON.stringify({iss:ISSUER,sub:flags.sub,aud:client,nonce:params.nonce,iat:t,exp:t+300,...flags.claims}));
   const sig=b64(await crypto.subtle.sign('Ed25519',key.privateKey,enc.encode(header+'.'+claims)));
   return Response.json({access_token:token,token_type:'Bearer',id_token:header+'.'+claims+'.'+sig});
  }
  if(url.endsWith('/jwks'))return Response.json({keys:[pub]});
  assert.equal(o.headers.authorization,'Bearer '+token);
  return Response.json({sub:flags.profileSub||flags.sub,preferred_username:'example_id'});
 };
 const handle=createChatBFF({enabled:true,store,fetchImpl,clock:()=>t});
 const start=async(intent='signin',extra={})=>{
  const response=await handle(new Request(ORIGIN+'/api/identity/start',{method:'POST',headers:{origin:ORIGIN,'x-diamond-identity':'bff','content-type':'application/json',...extra},body:JSON.stringify({intent})}));
  const data=await response.json();
  if(response.ok){const u=new URL(data.authorizationURL);assert.equal(u.origin,new URL(ISSUER).origin);assert.equal(u.searchParams.get('code_challenge_method'),'S256');params.nonce=u.searchParams.get('nonce');params.challenge=u.searchParams.get('code_challenge');params.state=u.searchParams.get('state');params.cookie=response.headers.get('set-cookie').split(';')[0];assert.ok(!data.authorizationURL.includes('code_verifier'));assert.match(response.headers.get('set-cookie'),/HttpOnly/)}
  return response;
 };
 const callback=async(overrides={})=>{
  const {cookie=params.cookie,state=params.state,iss=ISSUER,...rest}=overrides;
  const query=new URLSearchParams({state,code:'fixtureCode',iss,...rest});
  return handle(new Request(CALLBACK+'?'+query,{headers:{cookie}}));
 };
 return {handle,start,callback,params,flags,calls,links,ownerLinks,history,local,pending,store};
}
test('disabled by default and cross-origin or browser token-only starts rejected',async()=>{const a=await fixture();assert.equal((await createChatBFF({store:a.store})(new Request(ORIGIN+'/api/identity/start'))).status,503);assert.equal((await a.start('signin',{origin:'https://other.example'})).status,403);const r=await a.handle(new Request(ORIGIN+'/api/identity/start',{method:'POST',headers:{origin:ORIGIN,'x-diamond-identity':'bff','content-type':'application/json'},body:JSON.stringify({intent:'signin',accessToken:token})}));assert.equal(r.status,400);assert.deepEqual(a.calls,[])});
test('valid code+PKCE+nonce+Ed25519 verified, opaque cookie, repeat login same owner, replay denied',async()=>{const a=await fixture();assert.equal((await a.start()).status,200);let r=await a.callback();assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/');assert.match(r.headers.get('set-cookie'),/opaque-member-owner-1/);assert.ok(!r.headers.get('set-cookie').includes(token));assert.equal((await a.callback()).status,401);await a.start();r=await a.callback();assert.match(r.headers.get('set-cookie'),/opaque-member-owner-1/);assert.equal(a.links.size,1)});
test('bad browser cookie, state, issuer, ID audience and nonce, userinfo sub fail before linking',async()=>{for(const config of [{cookie:'bad'},{state:'x'.repeat(43)},{iss:'https://wrong.example'},{claims:{aud:'other'}},{claims:{nonce:'other'}},{profileSub:'other'}]){const a=await fixture();await a.start();if(config.claims)a.flags.claims=config.claims;if(config.profileSub)a.flags.profileSub=config.profileSub;const r=await a.callback(config.claims||config.profileSub?{}:config);assert.equal(r.status,401);assert.equal(a.links.size,0)}});
test('explicit link preserves legacy owner/history; consent, reauth session continuity and conflicts required',async()=>{const a=await fixture();a.local.value={ownerId:'oldOwner',sessionHash:'old-session'};assert.equal((await a.start()).status,409);assert.equal((await a.start('link')).status,409);a.flags.approval={...a.local.value,expiresAt:t+60};assert.equal((await a.start('link')).status,200);assert.equal((await a.callback()).status,303);assert.deepEqual(a.history.get('oldOwner'),['existing private history']);assert.equal(a.links.get(ISSUER+'\u0000subject-A'),'oldOwner');a.flags.sub='subject-B';a.flags.approval={...a.local.value,expiresAt:t+60};await a.start('link');assert.equal((await a.callback()).status,409);assert.equal(a.links.size,1);a.flags.sub='subject-A';a.flags.approval={...a.local.value,expiresAt:t+60};await a.start('link');a.local.value={ownerId:'different-owner',sessionHash:'different'};assert.equal((await a.callback()).status,409);assert.equal(a.links.size,1)});
test('pending rotation, budget and no cross-account switch',async()=>{const a=await fixture();a.flags.denyBudget=true;assert.equal((await a.start()).status,429);a.flags.denyBudget=false;await a.start();const old={state:a.params.state,cookie:a.params.cookie};await a.start('signin',{cookie:old.cookie});assert.equal((await a.callback({cookie:old.cookie,state:old.state})).status,401);a.local.value={ownerId:'already-here',sessionHash:'session'};assert.equal((await a.callback()).status,409);assert.equal(a.links.size,0)});
