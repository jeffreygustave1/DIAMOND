import {json,sameOrigin} from "./_shared.js";
import {signInExternal} from "./_external.js";

async function twilioRequest(env,resource,fields){
  const account=env.TWILIO_ACCOUNT_SID;
  const response=await fetch("https://verify.twilio.com/v2/Services/"+encodeURIComponent(env.TWILIO_VERIFY_SERVICE_SID)+"/"+resource,{
    method:"POST",
    headers:{
      authorization:"Basic "+btoa(account+":"+env.TWILIO_AUTH_TOKEN),
      "content-type":"application/x-www-form-urlencoded"
    },
    body:new URLSearchParams(fields)
  });
  const data=await response.json();
  if(!response.ok)throw new Error(data.message||"Phone verification could not be completed.");
  return data;
}

export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  if(!env.TWILIO_ACCOUNT_SID||!env.TWILIO_AUTH_TOKEN||!env.TWILIO_VERIFY_SERVICE_SID)return json({error:"Phone sign-in is not configured for this deployment."},503);
  if(!env.DB)return json({error:"Account storage is unavailable. Phone sign-in cannot create or link an account right now."},503);
  try{
    const body=await request.json();
    const phone=String(body.phone||"").trim();
    if(!/^\+[1-9]\d{7,14}$/.test(phone))return json({error:"Enter a phone number in international format, such as +14155552671."},400);
    if(body.action==="send"){
      await twilioRequest(env,"Verifications",{To:phone,Channel:"sms"});
      return json({ok:true,message:"Verification code sent."});
    }
    if(body.action==="verify"){
      const code=String(body.code||"").trim();
      if(!/^\d{4,10}$/.test(code))return json({error:"Enter the verification code sent to your phone."},400);
      const result=await twilioRequest(env,"VerificationCheck",{To:phone,Code:code});
      if(result.status!=="approved")return json({error:"That code is incorrect or has expired."},401);
      const cookie=await signInExternal(request,env,{provider:"phone",subject:phone});
      return json({ok:true,authenticated:true,phone},200,{"set-cookie":cookie});
    }
    return json({error:"Choose send or verify to continue."},400);
  }catch(error){
    return json({error:error.message||"Phone sign-in failed."},503);
  }
}
