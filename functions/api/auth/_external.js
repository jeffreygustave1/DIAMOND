import {getSession,createAccountSession,sessionCookie,hashSecret} from "../_auth.js";
import {passwordHash} from "./_shared.js";

export async function signInExternal(request,env,{provider,subject,email="",displayName=""}){
  if(!env.DB)throw new Error("Account storage is unavailable. Try again after the workspace database recovers.");
  if(!provider||!subject)throw new Error("The identity provider did not return a valid account.");
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS identity_links (provider TEXT NOT NULL, provider_subject TEXT NOT NULL, user_id TEXT NOT NULL, provider_email TEXT, linked_at TEXT NOT NULL, PRIMARY KEY(provider,provider_subject))").run();
  const oldSession=await getSession(request,env);
  const existing=await env.DB.prepare("SELECT user_id FROM identity_links WHERE provider=? AND provider_subject=?").bind(provider,subject).first();
  if(existing&&oldSession?.user_id&&existing.user_id!==oldSession.user_id)throw new Error("This identity is already linked to another DIAMOND account. Sign in to that account first.");
  let userId=existing?.user_id||oldSession?.user_id||"";
  if(!userId){
    if(email){
      const emailOwner=await env.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE").bind(email).first();
      if(emailOwner)userId=emailOwner.id;
    }
    if(!userId){
      const syntheticEmail=provider+"-"+(await hashSecret(subject)).slice(0,48)+"@identity.invalid";
      const prior=await env.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE").bind(syntheticEmail).first();
      userId=prior?.id||crypto.randomUUID();
      if(!prior){
        const derived=await passwordHash(crypto.randomUUID()+crypto.randomUUID());
        const now=new Date().toISOString();
        await env.DB.prepare("INSERT INTO users (id,email,password_hash,password_salt,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(userId,syntheticEmail,derived.hash,derived.salt,now,now).run();
      }
    }
  }
  if(!existing)await env.DB.prepare("INSERT INTO identity_links (provider,provider_subject,user_id,provider_email,linked_at) VALUES (?,?,?,?,?)").bind(provider,subject,userId,email||null,new Date().toISOString()).run();
  if(oldSession&&!oldSession.user_id){
    await env.DB.batch([
      env.DB.prepare("UPDATE conversations SET owner_id=? WHERE owner_id=?").bind(userId,oldSession.owner_id),
      env.DB.prepare("UPDATE library_items SET owner_id=? WHERE owner_id=?").bind(userId,oldSession.owner_id),
      env.DB.prepare("DELETE FROM guest_sessions WHERE token_hash=?").bind(oldSession.token_hash)
    ]);
  }else if(oldSession?.user_id)await env.DB.prepare("DELETE FROM guest_sessions WHERE token_hash=?").bind(oldSession.token_hash).run();
  if(displayName){
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS user_profiles (user_id TEXT PRIMARY KEY NOT NULL, display_name TEXT NOT NULL DEFAULT '', profile_picture TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL)").run();
    await env.DB.prepare("INSERT INTO user_profiles (user_id,display_name,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET display_name=CASE WHEN user_profiles.display_name='' THEN excluded.display_name ELSE user_profiles.display_name END,updated_at=excluded.updated_at").bind(userId,displayName.slice(0,60),new Date().toISOString()).run();
  }
  const session=await createAccountSession(env,userId);
  return sessionCookie(session.token,2592000);
}

export function oauthStateCookie(value,maxAge=600,sameSite="Lax"){
  return "diamond_oauth_state="+encodeURIComponent(value)+"; Path=/api/auth; Max-Age="+maxAge+"; HttpOnly; Secure; SameSite="+sameSite;
}
export function readOAuthState(request){
  const part=(request.headers.get("Cookie")||"").split(";").map(value=>value.trim()).find(value=>value.startsWith("diamond_oauth_state="));
  return part?decodeURIComponent(part.slice("diamond_oauth_state=".length)):"";
}
export function randomState(){
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
export function base64url(value){
  const bytes=typeof value==="string"?new TextEncoder().encode(value):value;
  let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
export function decodeBase64url(value){
  const normalized=value.replace(/-/g,"+").replace(/_/g,"/");
  return Uint8Array.from(atob(normalized+"=".repeat((4-normalized.length%4)%4)),char=>char.charCodeAt(0));
}
export function readJwtPart(value){
  return JSON.parse(new TextDecoder().decode(decodeBase64url(value)));
}
