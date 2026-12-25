import {getSession,createAccountSession,sessionCookie} from "../_auth.js";
import {json,sameOrigin,passwordHash,equalHex,rateLimit,clearRateLimit,externalCredentialLocked,reservedExternalEmail} from "./_shared.js";
const DUMMY_SALT="9f4c2a7d1e6b8c305a2f7d4e1b6c9a80";
export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  if(!env.DB)return json({error:"Account storage is unavailable."},503);
  try{
    const body=await request.json(),email=String(body.email||"").trim().toLowerCase(),password=String(body.password||"");
    if(!email||email.length>254||!password||password.length>128)return json({error:"Enter your email and password."},400);
    if(reservedExternalEmail(email))return json({error:"Email or password is incorrect."},401);
    if(!await rateLimit(request,env,email,"login"))return json({error:"Too many sign-in attempts. Please wait 15 minutes and try again."},429);
    const user=await env.DB.prepare("SELECT id,email,password_hash,password_salt FROM users WHERE email=? COLLATE NOCASE").bind(email).first();
    if(externalCredentialLocked(user?.password_hash))return json({error:"Email or password is incorrect."},401);
    const derived=await passwordHash(password,user?.password_salt||DUMMY_SALT);
    if(!user||!equalHex(derived.hash,user.password_hash))return json({error:"Email or password is incorrect."},401);
    const old=await getSession(request,env);
    if(old&&!old.user_id){await env.DB.batch([env.DB.prepare("UPDATE conversations SET owner_id=? WHERE owner_id=?").bind(user.id,old.owner_id),env.DB.prepare("UPDATE library_items SET owner_id=? WHERE owner_id=?").bind(user.id,old.owner_id),env.DB.prepare("DELETE FROM guest_sessions WHERE token_hash=?").bind(old.token_hash)]);}
    else if(old)await env.DB.prepare("DELETE FROM guest_sessions WHERE token_hash=?").bind(old.token_hash).run();
    const session=await createAccountSession(env,user.id);
    await clearRateLimit(request,env,email,"login");
    return json({ok:true,authenticated:true,email:user.email},200,{"set-cookie":sessionCookie(session.token,2592000)});
  }catch(error){if(/D1_ERROR.*(?:daily|limit|quota)|exceeded.*row read limit/i.test(String(error?.message||error)))return json({error:"DIAMOND account storage has reached its daily capacity. Please try again after midnight UTC."},503);return json({error:"Sign-in failed. Please try again."},500);}
}
