import {getSession} from "../_auth.js";
import {readPremiumMembership,premiumAccessError} from "../_premium.js";
import {getProfile,voiceProfileStatus,defaultVoiceProfileId} from "./_profile.js";
import {sameOrigin} from "../auth/_shared.js";

const json=(body,status=200)=>Response.json(body,{status,headers:{"cache-control":"no-store"}});
export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  const session=await getSession(request,env);
  const membership=await readPremiumMembership(env,session,Date.now(),new URL(request.url).origin);
  if(membership.plan!=="premium"){
    const failure=premiumAccessError(membership);return json({error:failure.error,code:failure.code},failure.status);
  }
  if(!membership.voice)return json({error:"ROYCE voice is not configured in this deployment."},503);
  try{
    const body=await request.json();
    const close=body.action==="close";
    if(close&&!/^[A-Za-z0-9_-]{16,128}$/.test(String(body.sessionId||"")))return json({error:"Invalid call session."},400);
    if(!close&&(body.action!=="start"||body.offer?.type!=="offer"||typeof body.offer.sdp!=="string"||body.offer.sdp.length>24000))
      return json({error:"A supported WebRTC offer is required."},400);
    // The service binding is private; provider credentials and user identity are never supplied by the browser.
    // The provider must enforce account ownership, entitlement expiry, consent, connection limits and call duration.
    let voicePreference="default",identity={name:"ROYCE",pronouns:"he/him",character:"royce",pronunciation:"Royce"};
    if(!close){
      const profile=await getProfile(env,session.user_id),voice=await voiceProfileStatus(env,session.user_id,profile.character);
      if(body.character!==undefined&&body.character!==profile.character)return json({error:"Selected character changed. Refresh your assistant before starting the call."},409);
      if(profile.voicePreference==="personal"&&!voice.personalAvailable)return json({error:"Your personal voice enrollment is not verified."},503);
      if(profile.voicePreference!=="personal"&&!voice.defaultAvailable)return json({error:"The selected assistant's consented default voice is not configured."},503);
      voicePreference=profile.voicePreference;identity={name:profile.assistantName,pronouns:profile.pronouns,character:profile.character,pronunciation:profile.character==="royes"?"Royes":"Royce"};
    }
    const upstream=await env.ROYES_REALTIME.fetch("https://royes-realtime-internal/v1/session",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({action:close?"close":"start",memberId:session.user_id,entitlementExpiresAt:membership.validUntil,
        ...(close?{sessionId:String(body.sessionId)}:{offer:{type:"offer",sdp:body.offer.sdp},assistant:"royes",identity,voicePreference,defaultProfileId:defaultVoiceProfileId(env,identity.character)})})
    });
    if(!upstream.ok)return json({error:"ROYCE voice could not establish the requested session."},503);
    const result=await upstream.json();
    if(close)return json({closed:result.closed===true});
    if(!/^[A-Za-z0-9_-]{16,128}$/.test(String(result.sessionId||""))||result.answer?.type!=="answer"||typeof result.answer.sdp!=="string"||result.answer.sdp.length>24000)
      return json({error:"The voice provider returned an invalid session."},502);
    return json({sessionId:result.sessionId,answer:{type:"answer",sdp:result.answer.sdp}});
  }catch{return json({error:"ROYCE voice session could not be established."},503)}
}
