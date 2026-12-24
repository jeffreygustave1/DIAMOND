import {getSession,createAccountSession,sessionCookie,hashSecret} from "../_auth.js";
import {json,passwordHash} from "./_shared.js";

function setCookie(name,value,maxAge=600){
  return name+"="+encodeURIComponent(value)+"; Path=/; Max-Age="+maxAge+"; HttpOnly; Secure; SameSite=Lax";
}

async function ensureLinkTable(env){
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS identity_links (provider TEXT NOT NULL, provider_subject TEXT NOT NULL, user_id TEXT NOT NULL, provider_email TEXT, linked_at TEXT NOT NULL, PRIMARY KEY(provider,provider_subject))").run();
}

export async function onRequestGet({request,env}){
  if(!env.DB)return json({error:"Account storage is unavailable."},503);
  if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)return json({error:"Google sign-in has not been configured on this deployment."},503);
  const url=new URL(request.url);
  const code=url.searchParams.get("code");
  const state=url.searchParams.get("state");
  if(!code){
    const stateValue=crypto.randomUUID();
    const redirect=new URL(url.origin+"/api/auth/google");
    const authorize=new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authorize.searchParams.set("client_id",env.GOOGLE_CLIENT_ID);
    authorize.searchParams.set("redirect_uri",redirect.href);
    authorize.searchParams.set("response_type","code");
    authorize.searchParams.set("scope","openid email profile");
    authorize.searchParams.set("state",stateValue);
    authorize.searchParams.set("prompt","select_account");
    return Response.redirect(authorize.href,302,{"set-cookie":setCookie("diamond_oauth_state",stateValue)});
  }
  const cookie=(request.headers.get("Cookie")||"").split(";").map(v=>v.trim()).find(v=>v.startsWith("diamond_oauth_state="));
  const saved=cookie?decodeURIComponent(cookie.slice("diamond_oauth_state=".length)):"";
  if(!saved||saved!==state)return json({error:"The Google sign-in request expired. Please try again."},400);
  try{
    const redirect=new URL(url.origin+"/api/auth/google");
    const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{
      method:"POST",
      headers:{"content-type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:redirect.href,grant_type:"authorization_code"})
    });
    const tokens=await tokenResponse.json();
    if(!tokenResponse.ok||!tokens.id_token)return json({error:"Google sign-in could not be completed."},401);
    const parts=tokens.id_token.split(".");
    if(parts.length!==3)return json({error:"Google returned an invalid identity token."},401);
    const claims=JSON.parse(atob(parts[1].replace(/-/g,"+").replace(/_/g,"/")));
    const sub=String(claims.sub||"");
    const email=String(claims.email||"").trim().toLowerCase();
    if(!sub||!email)return json({error:"Google did not provide an email address."},401);
    await ensureLinkTable(env);
    const oldSession=await getSession(request,env);
    let link=await env.DB.prepare("SELECT user_id FROM identity_links WHERE provider=? AND provider_subject=?").bind("google",sub).first();
    let userId=link?.user_id||oldSession?.user_id||"";
    if(!userId){
      const syntheticEmail=`google-${(await hashSecret(sub)).slice(0,48)}@identity.invalid`;
      const existing=await env.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE").bind(syntheticEmail).first();
      userId=existing?.id||crypto.randomUUID();
      if(!existing){
        const derived=await passwordHash(`${crypto.randomUUID()}-${crypto.randomUUID()}`);
        const now=new Date().toISOString();
        await env.DB.prepare("INSERT INTO users (id,email,password_hash,password_salt,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(userId,syntheticEmail,derived.hash,derived.salt,now,now).run();
      }
    }
    if(!link)await env.DB.prepare("INSERT INTO identity_links (provider,provider_subject,user_id,provider_email,linked_at) VALUES (?,?,?,?,?)").bind("google",sub,userId,email,new Date().toISOString()).run();
    if(oldSession&&!oldSession.user_id){
      await env.DB.batch([
        env.DB.prepare("UPDATE conversations SET owner_id=? WHERE owner_id=?").bind(userId,oldSession.owner_id),
        env.DB.prepare("UPDATE library_items SET owner_id=? WHERE owner_id=?").bind(userId,oldSession.owner_id),
        env.DB.prepare("DELETE FROM guest_sessions WHERE token_hash=?").bind(oldSession.token_hash)
      ]);
    }
    const session=await createAccountSession(env,userId);
    return new Response(null,{status:302,headers:{location:new URL("/",url.origin).href,"set-cookie":sessionCookie(session.token,2592000)+", diamond_oauth_state=; Path=/; Max-Age=0"}});
  }catch(error){
    return json({error:String(error?.message||"Google sign-in failed.")},500);
  }
}
