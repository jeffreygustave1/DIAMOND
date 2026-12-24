import {getSession} from "../_auth.js";
import {readPremiumMembership,premiumAccessError} from "../_premium.js";
const KEY="royce-hd-rig-v1.glb";
const MAX=25*1024*1024;
const json=(value,status)=>Response.json(value,{status,headers:{"cache-control":"private, no-store","vary":"cookie","x-content-type-options":"nosniff"}});
/* The actual model is a server-owned binary in private storage, not a public static asset. */
export async function onRequestGet({request,env}){
 let membership;
 try{const session=await getSession(request,env);membership=await readPremiumMembership(env,session,Date.now(),new URL(request.url).origin)}catch{return json({error:"Premium membership could not be verified."},503)}
 if(membership.plan!=="premium"||membership.royes!==true){const failure=premiumAccessError(membership);return json({error:failure.error,code:failure.code},failure.status)}
 try{
  let body=null;
  if(env.ROYES_MODEL_KV?.get)body=await env.ROYES_MODEL_KV.get(KEY,"arrayBuffer");
  else if(env.ROYES_MODEL_BUCKET?.get){const object=await env.ROYES_MODEL_BUCKET.get(KEY);if(object&&object.size<=MAX)body=await object.arrayBuffer();}
  if(!(body instanceof ArrayBuffer)||body.byteLength<12||body.byteLength>MAX||new DataView(body).getUint32(0,true)!==0x46546c67)return json({error:"Private 3D model is not configured."},503);
  return new Response(body,{headers:{"content-type":"model/gltf-binary","cache-control":"private, no-store","vary":"cookie","x-content-type-options":"nosniff"}});
 }catch{return json({error:"Private 3D model is temporarily unavailable."},503)}
}
