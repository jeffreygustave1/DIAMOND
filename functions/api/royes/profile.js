import {getSession} from "../_auth.js";
import {readPremiumMembership,premiumAccessError} from "../_premium.js";
import {sameOrigin} from "../auth/_shared.js";
import {avatarPatch,preferencesPatch,parseAvatarCommand,getProfile,saveProfile,voiceProfileStatus,getSelectedCharacter,selectCharacter,isCharacter} from "./_profile.js";

const json=(value,status=200)=>Response.json(value,{status,headers:{"cache-control":"no-store"}});
async function access(request,env){
  const session=await getSession(request,env),membership=await readPremiumMembership(env,session,Date.now(),new URL(request.url).origin);
  if(membership.plan!=="premium"){const failure=premiumAccessError(membership);return {error:json({error:failure.error,code:failure.code},failure.status)}}
  return {userId:session.user_id,membership};
}
export async function onRequestGet({request,env}){
  const auth=await access(request,env);if(auth.error)return auth.error;
  try{const profile=await getProfile(env,auth.userId);return json({profile,voice:await voiceProfileStatus(env,auth.userId,profile.character)})}
  catch{return json({error:"Assistant preferences are unavailable."},503)}
}
export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  const auth=await access(request,env);if(auth.error)return auth.error;
  try{
    const body=await request.json();
    if(body.action==="character"){
      if(!isCharacter(body.character))return json({error:"Choose ROYCE or ROYES."},400);
      const profile=await selectCharacter(env,auth.userId,body.character);
      return json({profile,voice:await voiceProfileStatus(env,auth.userId,profile.character)});
    }
    const character=await getSelectedCharacter(env,auth.userId);
    if(body.character!==undefined&&(!isCharacter(body.character)||body.character!==character))return json({error:"Your selected character changed. Refresh your profile before saving."},409);
    if(body.action==="enroll_voice"){
      if(body.confirmConsent!==true)return json({error:"Explicit consent is required to start your own voice enrollment."},400);
      const capabilities=await voiceProfileStatus(env,auth.userId,character);
      if(!capabilities.enrollmentAvailable)return json({error:"Secure voice enrollment provider is not configured."},503);
      const response=await env.ROYES_REALTIME.fetch("https://royes-realtime-internal/v1/profile",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"start_enrollment",memberId:auth.userId,consentScope:"member-own-voice",consentVersion:"1"})});
      if(!response.ok)return json({error:"Voice enrollment could not start."},503);
      const value=await response.json();let url;try{url=new URL(value.url)}catch{return json({error:"Voice enrollment URL could not be verified."},502)}
      if(url.origin!==env.ROYES_VOICE_ENROLL_ORIGIN||url.protocol!=="https:"||url.username||url.password)return json({error:"Voice enrollment origin could not be verified."},502);
      return json({url:url.href});
    }
    if(body.action==="voice"){
      if(!["default","personal"].includes(body.voicePreference))return json({error:"Unknown voice preference."},400);
      if(body.voicePreference==="personal"&&!(await voiceProfileStatus(env,auth.userId,character)).personalAvailable)return json({error:"Finish verified consented personal voice enrollment first."},403);
      return json({profile:await saveProfile(env,auth.userId,{},body.voicePreference,character)});
    }
    if(body.action==="preferences"){
      const patch=preferencesPatch(body.preferences);if(!patch)return json({error:"Use an allowed name, pronouns, or on-screen position."},400);
      return json({profile:await saveProfile(env,auth.userId,patch,undefined,character)});
    }
    const patch=body.action==="command"?parseAvatarCommand(body.command):avatarPatch(body.accessories);
    if(!patch)return json({error:"Choose an allowed accessory or say, for example, 'wear a cowboy hat'."},400);
    return json({profile:await saveProfile(env,auth.userId,patch,undefined,character)});
  }catch{return json({error:"ROYCE preferences could not be saved."},503)}
}
