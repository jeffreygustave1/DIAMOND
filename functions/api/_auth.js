const COOKIE="diamond_guest";
function readCookie(request){
  const header=request.headers.get("Cookie")||"";
  const part=header.split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE+"="));
  return part?part.slice(COOKIE.length+1):"";
}
async function digest(value){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
export async function hashSecret(value){return digest(value);}
export async function getSession(request,env,{strict=false}={}){
  if(!env.DB)return null;
  const token=readCookie(request);
  if(!/^[A-Za-z0-9_-]{40,60}$/.test(token))return null;
  try{
    const hash=await digest(token);
    return await env.DB.prepare("SELECT owner_id,user_id,token_hash FROM guest_sessions WHERE token_hash=? AND expires_at>?").bind(hash,new Date().toISOString()).first();
  }catch(error){
    if(strict)throw error;
    return null;
  }
}
export async function getSessionOwner(request,env){
  try{
    const session=await getSession(request,env);
    if(session?.owner_id)return session.owner_id;
  }catch{}
  const token=readCookie(request);
  if(/^[A-Za-z0-9_-]{40,60}$/.test(token))return "guest:"+await digest(token);
  return null;
}
export async function createAccountSession(env,userId){
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  let binary="";for(const b of bytes)binary+=String.fromCharCode(b);
  const token=btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  const hash=await digest(token),now=new Date();
  const expires=new Date(now.getTime()+30*24*60*60*1000).toISOString();
  await env.DB.prepare("INSERT INTO guest_sessions (token_hash,owner_id,user_id,created_at,expires_at) VALUES (?,?,?,?,?)").bind(hash,userId,userId,now.toISOString(),expires).run();
  return {token,hash,expires};
}
export function expiredSessionCookie(){return COOKIE+"=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax";}
export async function createGuestSession(env){
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  let binary="";for(const b of bytes)binary+=String.fromCharCode(b);
  const token=btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  const hash=await digest(token),ownerId=crypto.randomUUID(),now=new Date();
  const expires=new Date(now.getTime()+90*24*60*60*1000).toISOString();
  await env.DB.prepare("INSERT INTO guest_sessions (token_hash,owner_id,created_at,expires_at) VALUES (?,?,?,?)").bind(hash,ownerId,now.toISOString(),expires).run();
  return {ownerId,token};
}
export function sessionCookie(token,maxAge=7776000){
  return COOKIE+"="+token+"; Path=/; Max-Age="+maxAge+"; HttpOnly; Secure; SameSite=Lax";
}
