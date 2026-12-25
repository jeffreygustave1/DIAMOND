// Isolated canonical BFF candidate. Not mounted in Pages functions or production config.
import {ISSUER,verifyIDToken} from './issuer-verifier.mjs';
export const ORIGIN='https://diamondchat.pages.dev';
export const CALLBACK=ORIGIN+'/api/identity/callback'; // reviewed registry addition required
const CLIENT='BHmD7n2Hj6lutrs6rDHs9p8TIQTmGWx3';
const AUTH=ISSUER+'/oauth2/authorize',TOKEN=ISSUER+'/oauth2/token',JWKS=ISSUER+'/jwks',USERINFO=ISSUER+'/oauth2/userinfo';
const PENDING='__Host-diamond_oauth_pending';
const enc=new TextEncoder(), b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const rand=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const sha=async value=>b64(await crypto.subtle.digest('SHA-256',enc.encode(value)));
const cookie=(v,age)=>PENDING+'='+v+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const clear=()=>cookie('',0);
const readCookie=req=>{const a=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(PENDING+'='));return a.length===1?a[0].slice(PENDING.length+1):''};
const opaque=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
const h=()=>new Headers({'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'});
const json=(v,status=200,cookies=[])=>{const headers=h();for(const c of cookies)headers.append('set-cookie',c);return Response.json(v,{status,headers})};
const err=(status,cookies=[])=>json({error:status===503?'Sign-in is temporarily unavailable.':status===409?'Account link requires your explicit approval and verified local account.':status===429?'Too many sign-in attempts. Try again later.':'Start sign-in again.'},status,cookies);
async function limitedJson(response,max=32768){
 if(!response.ok)throw Object.assign(Error('upstream'),{status:response.status===429||response.status>=500?503:401});
 const reader=response.body?.getReader();if(!reader)throw Error('missing body');
 let n=0,parts=[];try{for(;;){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>max)throw Error('size');parts.push(x.value)}}finally{try{await reader.cancel()}catch{}}
 const bytes=new Uint8Array(n);let at=0;for(const p of parts){bytes.set(p,at);at+=p.length}
 const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!data||typeof data!=='object'||Array.isArray(data))throw Error('json');return data;
}
const upstream=async(fetchImpl,url,opts={})=>limitedJson(await fetchImpl(url,{...opts,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)}));
const localOrigin=req=>req.headers.get('origin')===ORIGIN&&req.headers.get('x-diamond-identity')==='bff'&&(!req.headers.has('sec-fetch-site')||req.headers.get('sec-fetch-site')==='same-origin')&&req.headers.get('content-type')==='application/json';
// Store contract: every operation runs on trusted server-side adapters, never on request fields.
// startBudget(req,t): atomic bounded keyed ingress, no raw IP retention.
// localSession(req): verified existing Chat cookie, returns {ownerId,sessionHash}; null for guest.
// consumeLinkApproval(req,local,t): atomically consumes separately-issued recent local reauth + explicit reviewed link consent, bound to same session and owner.
// putPending(record,oldTokenHash): bounded expiry, atomically replaces old attempt; consumePending(tokenHash,stateHash,t): atomic DELETE RETURNING.
// finishIdentity({issuer,sub,diamondId,local,pending}): atomic authoritative owner mapping+session rotation; explicit link only, no auto merge, conflict if local identity changed; returns {cookie} only.
// No store adapter is shipped or bound in production by this draft.
export function createChatBFF({enabled=false,store,fetchImpl=fetch,clock=()=>Math.floor(Date.now()/1000)}={}){
 return async function handle(req){
  let url;try{url=new URL(req.url)}catch{return err(403)}
  if(url.origin!==ORIGIN)return err(403);
  if(!enabled||!store)return err(503);
  if(url.pathname==='/api/identity/start'){
   if(req.method!=='POST'||!localOrigin(req))return err(403);
   let body;try{body=await limitedJson(new Response(req.body),128)}catch{return err(400)}
   if(Object.keys(body).length!==1||!['signin','link'].includes(body.intent))return err(400);
   try{
    if(!await store.startBudget(req,clock()))return err(429);
    const local=await store.localSession(req);
    let linkApproval=null;
    if(body.intent==='link'){
     if(!local?.ownerId||!local.sessionHash)return err(409);
     linkApproval=await store.consumeLinkApproval(req,local,clock());
     if(!linkApproval||linkApproval.ownerId!==local.ownerId||linkApproval.sessionHash!==local.sessionHash||!Number.isFinite(linkApproval.expiresAt)||linkApproval.expiresAt<=clock())return err(409);
    }else if(local)return err(409); // no silent account switch or implicit link
    const browser=rand(),state=rand(),verifier=rand(),nonce=rand(),old=readCookie(req);
    await store.putPending({tokenHash:await sha(browser),stateHash:await sha(state),verifier,nonce,expiresAt:clock()+300,intent:body.intent,linkApproval},opaque(old)?await sha(old):null);
    const auth=new URL(AUTH);auth.search=new URLSearchParams({client_id:CLIENT,redirect_uri:CALLBACK,response_type:'code',scope:'openid profile',state,nonce,code_challenge:await sha(verifier),code_challenge_method:'S256'});
    return json({authorizationURL:auth.href},200,[cookie(browser,300)]);
   }catch{return err(503)}
  }
  if(url.pathname!=='/api/identity/callback'||req.method!=='GET')return err(404);
  const browser=readCookie(req),state=url.searchParams.get('state'),code=url.searchParams.get('code');
  if(!opaque(browser)||!opaque(state)||url.searchParams.getAll('state').length!==1)return err(401,[clear()]);
  try{
   const pending=await store.consumePending(await sha(browser),await sha(state),clock());
   if(!pending||pending.expiresAt<=clock())return err(401,[clear()]);
   if(url.searchParams.has('error')||url.searchParams.getAll('code').length!==1||!code||code.length>2048||/[\u0000-\u001f\u007f]/.test(code))return err(401,[clear()]);
   // Issuer response issuer parameter is required for this new registered BFF callback.
   if(url.searchParams.getAll('iss').length!==1||url.searchParams.get('iss')!==ISSUER)return err(401,[clear()]);
   const local=await store.localSession(req);
   if(pending.intent==='link'){
    if(!local||local.ownerId!==pending.linkApproval?.ownerId||local.sessionHash!==pending.linkApproval?.sessionHash||pending.linkApproval.expiresAt<=clock())return err(409,[clear()]);
   }else if(local)return err(409,[clear()]);
   const tokens=await upstream(fetchImpl,TOKEN,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},body:new URLSearchParams({grant_type:'authorization_code',client_id:CLIENT,code,redirect_uri:CALLBACK,code_verifier:pending.verifier})});
   if(typeof tokens.access_token!=='string'||!/^[A-Za-z0-9_-]{24,2048}$/.test(tokens.access_token)||String(tokens.token_type).toLowerCase()!=='bearer'||typeof tokens.id_token!=='string')return err(401,[clear()]);
   const jwks=await upstream(fetchImpl,JWKS,{headers:{accept:'application/json'}});
   let claims;try{claims=await verifyIDToken(tokens.id_token,jwks,CLIENT,pending.nonce,clock())}catch{return err(401,[clear()])}
   const profile=await upstream(fetchImpl,USERINFO,{headers:{authorization:'Bearer '+tokens.access_token,accept:'application/json'}});
   const diamondId=String(profile['https://diamondbot.pages.dev/claims/diamond_id']||profile.preferred_username||'');
   if(profile.sub!==claims.sub||!/^[A-Za-z0-9._-]{3,32}$/.test(diamondId))return err(401,[clear()]);
   // Never hand tokens or raw provider profile to owner store.
   const result=await store.finishIdentity({issuer:ISSUER,sub:claims.sub,diamondId,local,pending:{intent:pending.intent,linkApproval:pending.linkApproval}});
   if(!result?.cookie)return err(409,[clear()]);
   const headers=h();headers.set('location','/');headers.append('set-cookie',clear());headers.append('set-cookie',result.cookie);return new Response(null,{status:303,headers});
  }catch(e){return err(e?.status===401?401:503,[clear()])}
 };
}
