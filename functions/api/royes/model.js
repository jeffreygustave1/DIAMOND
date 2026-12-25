/* Exact approved male ROYCE assets, private and verified Premium only.
 * No static file, public redirect, arbitrary storage key or caller entitlement. */
import {getSession} from "../_auth.js";
import {rateLimit} from "../auth/_shared.js";
const ASSETS=Object.freeze({
 model:Object.freeze({parts:Object.freeze([Object.freeze({key:"royce-hd-rig-v1.glb.part.000",size:2949120}),Object.freeze({key:"royce-hd-rig-v1.glb.part.001",size:2183760})]),size:5132880,mime:"model/gltf-binary",sha256:"355721b380a009c0294f16b09756fb848592d75d05180700713faf3d9ebd63bb"}),
 seated:Object.freeze({key:"royes-approved-seated-v1.png",size:1804257,mime:"image/png",sha256:"40ce40794389e82c3f9e29c6913914179115eff62f80e85063127ce417dbcef0"}),
 portrait:Object.freeze({key:"royce-approved-portrait-v1.png",size:1421968,mime:"image/png",sha256:"7674891ccdb3184ba98cbafd65771beeb40801f0c56814ed76b301cd17d4f43f"})
});
const headers=Object.freeze({"Cache-Control":"private, no-store, max-age=0","CDN-Cache-Control":"no-store","Vary":"Cookie","Cross-Origin-Resource-Policy":"same-origin","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"});
const fail=(error,status)=>Response.json({error},{status,headers});
const verified=async(env,session)=>{
 if(!session?.user_id)return false;
 const row=await env.DB.prepare("SELECT l.sub FROM diamond_identity_links l JOIN diamond_owner_premium_grants g ON g.sub=l.sub JOIN users u ON u.id=l.user_id WHERE l.user_id=?").bind(session.user_id).first();
 return typeof row?.sub==="string"&&row.sub.length>0;
};
export async function onRequestGet({request,env}){
 const url=new URL(request.url),origin=request.headers.get("Origin"),site=request.headers.get("Sec-Fetch-Site");
 if(origin&&origin!==url.origin||site&&site!=="same-origin"&&site!=="none")return fail("Request origin is unavailable.",403);
 if(!((url.searchParams.get("character")==="royce"&&["model","portrait"].includes(url.searchParams.get("format")))||(url.searchParams.get("character")==="royes"&&url.searchParams.get("format")==="seated")))return fail("Unknown character asset.",400);
 if([...url.searchParams.keys()].some(k=>k!=="character"&&k!=="format")||url.searchParams.getAll("character").length!==1||url.searchParams.getAll("format").length!==1)return fail("Unknown character asset.",400);
 const format=url.searchParams.get("format"),asset=ASSETS[format];
 try{
  const session=await getSession(request,env,{strict:true});
  if(!await verified(env,session))return fail("Royce requires a verified Premium account.",403);
  if(!env.ROYES_MODEL_KV?.get)return fail("The approved private character is not configured.",503);
  if(!await rateLimit(request,env,session.user_id,"royce-character-"+format))return fail("Character loading is temporarily rate limited.",429);
  let body;
  if(asset.parts){
   // Two fixed binary chunks of the reviewed GLB, never arbitrary names or text.
   const parts=await Promise.all(asset.parts.map(p=>env.ROYES_MODEL_KV.get(p.key,"arrayBuffer")));
   if(parts.some((v,i)=>!(v instanceof ArrayBuffer)||v.byteLength!==asset.parts[i].size))return fail("The approved private character is unavailable.",503);
   const joined=new Uint8Array(asset.size);let offset=0;for(const part of parts){joined.set(new Uint8Array(part),offset);offset+=part.byteLength;}body=joined.buffer;
  }else body=await env.ROYES_MODEL_KV.get(asset.key,"arrayBuffer");
  if(!(body instanceof ArrayBuffer)||body.byteLength!==asset.size)return fail("The approved private character is unavailable.",503);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",body)),v=>v.toString(16).padStart(2,"0")).join("");
  if(digest!==asset.sha256)return fail("The approved private character is unavailable.",503);
  // A session may have been revoked while private storage was being read.
  const current=await getSession(request,env,{strict:true});
  if(!current||current.token_hash!==session.token_hash||!await verified(env,current))return fail("Royce requires a verified Premium account.",403);
  return new Response(body,{headers:{...headers,"Content-Type":asset.mime}});
 }catch{return fail("The approved private character is temporarily unavailable.",503);}
}
