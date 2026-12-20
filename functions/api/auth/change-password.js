import {getSession} from "../_auth.js";
import {json,sameOrigin,passwordHash,equalHex,rateLimit,clearRateLimit} from "./_shared.js";
export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  if(!env.DB)return json({error:"Account storage is unavailable."},503);
  try{
    const session=await getSession(request,env);
    if(!session?.user_id)return json({error:"Sign in to change your password."},401);
    const body=await request.json();
    const currentPassword=String(body.currentPassword||"");
    const newPassword=String(body.newPassword||"");
    if(!currentPassword||currentPassword.length>128)return json({error:"Enter your current password."},400);
    if(newPassword.length<12||newPassword.length>128)return json({error:"Use a new password between 12 and 128 characters."},400);
    const user=await env.DB.prepare("SELECT id,email,password_hash,password_salt FROM users WHERE id=?").bind(session.user_id).first();
    if(!user)return json({error:"Account not found."},404);
    if(!await rateLimit(request,env,user.email,"password-change"))return json({error:"Too many attempts. Please wait 15 minutes and try again."},429);
    const current=await passwordHash(currentPassword,user.password_salt);
    if(!equalHex(current.hash,user.password_hash))return json({error:"Your current password is incorrect."},401);
    const reused=await passwordHash(newPassword,user.password_salt);
    if(equalHex(reused.hash,user.password_hash))return json({error:"Choose a password you have not used for this account."},400);
    const next=await passwordHash(newPassword);
    const now=new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET password_hash=?,password_salt=?,updated_at=? WHERE id=?").bind(next.hash,next.salt,now,user.id),
      env.DB.prepare("DELETE FROM guest_sessions WHERE user_id=? AND token_hash!=?").bind(user.id,session.token_hash)
    ]);
    await clearRateLimit(request,env,user.email,"password-change");
    return json({ok:true,message:"Password changed. Other signed-in devices have been signed out."});
  }catch{return json({error:"Your password could not be changed. Please try again."},500);}
}
