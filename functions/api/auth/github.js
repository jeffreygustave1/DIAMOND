import {json} from "./_shared.js";
import {signInExternal,randomState} from "./_external.js";
import {encryptGithubToken,ensureGithubTables,githubConfigured,githubFetch} from "../github/_shared.js";

function stateCookie(value,maxAge=600){
  return "diamond_github_state="+encodeURIComponent(value)+"; Path=/api/auth/github; Max-Age="+maxAge+"; HttpOnly; Secure; SameSite=Lax";
}
function readState(request){
  const cookie=(request.headers.get("Cookie")||"").split(";").map(value=>value.trim()).find(value=>value.startsWith("diamond_github_state="));
  return cookie?decodeURIComponent(cookie.slice("diamond_github_state=".length)):"";
}
export async function onRequestGet({request,env}){
  if(!githubConfigured(env))return json({error:"GitHub coding is not configured for this deployment."},503);
  const url=new URL(request.url),callback=url.origin+"/api/auth/github";
  if(url.searchParams.has("error"))return json({error:"GitHub authorization was canceled or denied."},400);
  const code=url.searchParams.get("code");
  if(!code){
    const state=randomState();
    const authorize=new URL("https://github.com/login/oauth/authorize");
    authorize.search=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,redirect_uri:callback,scope:"repo read:user",state}).toString();
    return new Response(null,{status:302,headers:{location:authorize.href,"set-cookie":stateCookie(state)}});
  }
  const state=url.searchParams.get("state");
  if(!state||state!==readState(request))return json({error:"GitHub authorization expired or could not be verified. Try again."},400);
  try{
    const tokenResponse=await fetch("https://github.com/login/oauth/access_token",{
      method:"POST",
      headers:{accept:"application/json","content-type":"application/json"},
      body:JSON.stringify({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,code,redirect_uri:callback,state})
    });
    const tokenData=await tokenResponse.json();
    if(!tokenResponse.ok||!tokenData.access_token||tokenData.error)throw new Error("GitHub could not complete authorization.");
    const scopes=String(tokenData.scope||"").split(/[,\s]+/).filter(Boolean);
    if(!scopes.includes("repo"))throw new Error("GitHub authorization must include repository access.");
    const user=await githubFetch(tokenData.access_token,"/user");
    if(!user.id||!user.login)throw new Error("GitHub did not return a valid account.");
    const sessionCookie=await signInExternal(request,env,{provider:"github",subject:String(user.id),displayName:String(user.name||user.login)});
    await ensureGithubTables(env);
    const identity=await env.DB.prepare("SELECT user_id FROM identity_links WHERE provider='github' AND provider_subject=?").bind(String(user.id)).first();
    if(!identity?.user_id)throw new Error("GitHub account could not be linked to the DIAMOND workspace.");
    const encryptedToken=await encryptGithubToken(tokenData.access_token,env.GITHUB_TOKEN_ENCRYPTION_KEY);
    await env.DB.prepare("INSERT INTO github_connections (user_id,github_id,login,encrypted_token,connected_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET github_id=excluded.github_id,login=excluded.login,encrypted_token=excluded.encrypted_token,connected_at=excluded.connected_at")
      .bind(identity.user_id,String(user.id),String(user.login).slice(0,100),encryptedToken,new Date().toISOString()).run();
    const headers=new Headers({location:url.origin+"/?github=connected"});
    headers.append("set-cookie",sessionCookie);
    headers.append("set-cookie",stateCookie("",0));
    return new Response(null,{status:302,headers});
  }catch(error){
    return json({error:error.message||"GitHub authorization failed."},503);
  }
}
