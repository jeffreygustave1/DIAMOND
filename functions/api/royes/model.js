import {getSession} from "../_auth.js";
import {readPremiumMembership,premiumAccessError} from "../_premium.js";
import {getSelectedCharacter} from "./_profile.js";
const FILES=Object.freeze({royce:Object.freeze({model:"royce-hd-rig-v1.glb"}),royes:Object.freeze({model:"royes-hd-rig-v1.glb",portrait:"royes-seated-portrait-v1.png"})});
const MAX=25*1024*1024;
const headers={"cache-control":"private, no-store","vary":"cookie","x-content-type-options":"nosniff"};
const json=(value,status)=>Response.json(value,{status,headers});
/* Authenticated, member-selected, fixed-key private storage only. */
export async function onRequestGet({request,env}){
 let membership,session;const url=new URL(request.url);
 try{session=await getSession(request,env);membership=await readPremiumMembership(env,session,Date.now(),url.origin)}catch{return json({error:"Premium membership could not be verified."},503)}
 if(membership.plan!=="premium"||membership.royes!==true){const failure=premiumAccessError(membership);return json({error:failure.error,code:failure.code},failure.status)}
 try{
  const selected=await getSelectedCharacter(env,session.user_id);
  if(!Object.hasOwn(FILES,selected))return json({error:"Character selection is unavailable."},503);
  const requested=url.searchParams.get("character"),format=url.searchParams.get("format")||"model";
  if(requested!==null&&!Object.hasOwn(FILES,requested))return json({error:"Unknown character."},400);
  if(requested!==null&&requested!==selected)return json({error:"Switch to this character in your Premium profile first."},403);
  if(!Object.hasOwn(FILES[selected],format))return json({error:"This private character asset is not configured."},503);
  const key=FILES[selected][format];let body=null;
  if(env.ROYES_MODEL_KV?.get)body=await env.ROYES_MODEL_KV.get(key,"arrayBuffer");
  else if(env.ROYES_MODEL_BUCKET?.get){const object=await env.ROYES_MODEL_BUCKET.get(key);if(object&&object.size<=MAX)body=await object.arrayBuffer();}
  if(!(body instanceof ArrayBuffer)||body.byteLength<12||body.byteLength>MAX)return json({error:"Private character asset is not configured."},503);
  const view=new DataView(body),valid=format==="model"?view.getUint32(0,true)===0x46546c67:view.getUint32(0,false)===0x89504e47&&view.getUint32(4,false)===0x0d0a1a0a;
  if(!valid)return json({error:"Private character asset is not configured."},503);
  return new Response(body,{headers:{...headers,"content-type":format==="model"?"model/gltf-binary":"image/png"}});
 }catch{return json({error:"Private character asset is temporarily unavailable."},503)}
}
