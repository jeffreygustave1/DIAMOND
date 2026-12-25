import {getSession,createAccountSession,sessionCookie} from "../_auth.js";
import {json,sameOrigin,passwordHash,rateLimit,reservedExternalEmail} from "./_shared.js";
export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  if(!env.DB)return json({error:"Account storage is unavailable."},503);
  try{
    const body=await request.json(),email=String(body.email||"").trim().toLowerCase(),password=String(body.password||"");
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return json({error:"Enter a valid email address."},400);
    if(reservedExternalEmail(email))return json({error:"Enter a valid external email address."},400);
    if(password.length<12||password.length>128)return json({error:"Use a password between 12 and 128 characters."},400);
    if(!await rateLimit(request,env,email,"register"))return json({error:"Too many attempts. Please wait 15 minutes and try again."},429);
    const existing=await getSession(request,env);
    if(existing?.user_id)return json({error:"You are already signed in. Sign out before creating another account."},409);
    const oldOwner=existing?.owner_id||null;
    const id=crypto.randomUUID(),now=new Date().toISOString(),derived=await passwordHash(password);
    const statements=[
      env.DB.prepare("INSERT INTO users (id,email,password_hash,password_salt,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(id,email,derived.hash,derived.salt,now,now)
    ];
    if(oldOwner){
      statements.push(
        env.DB.prepare("UPDATE conversations SET owner_id=? WHERE owner_id=?").bind(id,oldOwner),
        env.DB.prepare("UPDATE library_items SET owner_id=? WHERE owner_id=?").bind(id,oldOwner),
        env.DB.prepare("DELETE FROM guest_sessions WHERE token_hash=?").bind(existing.token_hash)
      );
    }
    try{await env.DB.batch(statements);}
    catch(error){
      if(/unique|constraint/i.test(String(error?.message||error)))return json({error:"An account with that email may already exist. Try signing in instead."},409);
      throw error;
    }
    const session=await createAccountSession(env,id);
    return json({ok:true,authenticated:true,email,notice:"Account created. Email ownership is not yet verified."},201,{"set-cookie":sessionCookie(session.token,2592000)});
  }catch(error){if(/D1_ERROR.*(?:daily|limit|quota)|exceeded.*row read limit/i.test(String(error?.message||error)))return json({error:"DIAMOND account storage has reached its daily capacity. Please try again after midnight UTC."},503);return json({error:"Account creation failed. Please try again."},500);}
}
