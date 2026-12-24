import {json} from "./_shared.js";
import {signInExternal,oauthStateCookie,readOAuthState,randomState} from "./_external.js";

export async function onRequestGet({request,env}){
  const url=new URL(request.url);
  if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)return json({error:"Google sign-in is not configured for this deployment."},503);
  if(url.searchParams.has("error"))return json({error:"Google sign-in was canceled or denied."},400);
  const redirectUri=url.origin+"/api/auth/google";
  const code=url.searchParams.get("code");
  if(!code){
    const state=randomState();
    const authorize=new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authorize.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:redirectUri,response_type:"code",scope:"openid email profile",state,prompt:"select_account"}).toString();
    return new Response(null,{status:302,headers:{location:authorize.href,"set-cookie":oauthStateCookie(state)}});
  }
  if(!url.searchParams.get("state")||url.searchParams.get("state")!==readOAuthState(request))return json({error:"Google sign-in expired or could not be verified. Try again."},400);
  try{
    const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:redirectUri,grant_type:"authorization_code"})});
    const tokens=await tokenResponse.json();
    if(!tokenResponse.ok||!tokens.id_token)throw new Error("Google could not verify this sign-in.");
    const verifyResponse=await fetch("https://oauth2.googleapis.com/tokeninfo?id_token="+encodeURIComponent(tokens.id_token),{cache:"no-store"});
    const claims=await verifyResponse.json();
    if(!verifyResponse.ok||claims.aud!==env.GOOGLE_CLIENT_ID||!["accounts.google.com","https://accounts.google.com"].includes(claims.iss)||Number(claims.exp)<=Date.now()/1000||!(claims.email_verified===true||claims.email_verified==="true")||!claims.sub||!claims.email)throw new Error("Google returned an unverified or invalid account.");
    const cookie=await signInExternal(request,env,{provider:"google",subject:String(claims.sub),email:String(claims.email).toLowerCase(),displayName:String(claims.name||"")});
    const headers=new Headers({location:url.origin+"/"});
    headers.append("set-cookie",cookie);headers.append("set-cookie",oauthStateCookie("",0));
    return new Response(null,{status:302,headers});
  }catch(error){return json({error:error.message||"Google sign-in failed."},503);}
}
