import {getSession,createAccountSession,sessionCookie} from "./_auth.js";
import {json,sameOrigin} from "./auth/_shared.js";

async function ensureProfileColumn(env){
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS user_profiles (user_id TEXT PRIMARY KEY NOT NULL, display_name TEXT NOT NULL DEFAULT '', profile_picture TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL)").run();
}

export async function onRequestGet({request,env}){
  if(!env.DB)return json({error:"Profile storage is unavailable."},503);
  const session=await getSession(request,env);
  if(!session?.user_id)return json({error:"Sign in to view your profile."},401);
  await ensureProfileColumn(env);
  const profile=await env.DB.prepare("SELECT display_name,profile_picture,updated_at FROM user_profiles WHERE user_id=?").bind(session.user_id).first();
  return json({profile:profile||{display_name:"",profile_picture:""}});
}

export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  if(!env.DB)return json({error:"Profile storage is unavailable."},503);
  const session=await getSession(request,env);
  if(!session?.user_id)return json({error:"Create or sign in to an account before changing your profile."},401);
  try{
    const body=await request.json();
    const displayName=String(body.displayName||"").trim().slice(0,60);
    const picture=String(body.profilePicture||"").trim();
    if(picture&&!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(picture))return json({error:"Choose a JPEG, PNG, or WebP profile picture."},400);
    if(picture.length>3000000)return json({error:"Profile pictures must be smaller than 2 MB."},413);
    await ensureProfileColumn(env);
    await env.DB.prepare("INSERT INTO user_profiles (user_id,display_name,profile_picture,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,profile_picture=excluded.profile_picture,updated_at=excluded.updated_at")
      .bind(session.user_id,displayName,picture,new Date().toISOString()).run();
    return json({ok:true,profile:{display_name:displayName,profile_picture:picture}});
  }catch{
    return json({error:"Your profile could not be saved."},500);
  }
}
