import {json} from "./_shared.js";
import {signInExternal,oauthStateCookie,readOAuthState,randomState} from "./_external.js";

function dailyCapacity(error){
  return /D1_ERROR.*(?:daily row read limit|free tier daily|daily.*quota)|exceeded.*(?:daily )?row read limit/i.test(String(error?.message||error));
}
function capacityResponse(){
  const now=new Date(),retryAt=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+1));
  return json({error:"DIAMOND account storage has reached its daily capacity. Please try again after midnight UTC.",retryAt:retryAt.toISOString()},503,{"retry-after":String(Math.max(1,Math.ceil((retryAt-now)/1000)))});
}
const unavailable=()=>json({error:"Google sign-in is temporarily unavailable. Please try again later."},503);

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
  try{if(!url.searchParams.get("state")||url.searchParams.get("state")!==readOAuthState(request))return json({error:"Google sign-in expired or could not be verified. Try again."},400)}catch{return json({error:"Google sign-in expired or could not be verified. Try again."},400)}
  try{
    const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:redirectUri,grant_type:"authorization_code"})});
    if(tokenResponse.status===429||tokenResponse.status>=500)return unavailable();
    const tokens=await tokenResponse.json();
    if(!tokenResponse.ok||!tokens.id_token)return json({error:"Google could not verify this sign-in."},401);
    const verifyResponse=await fetch("https://oauth2.googleapis.com/tokeninfo?id_token="+encodeURIComponent(tokens.id_token),{cache:"no-store"});
    if(verifyResponse.status===429||verifyResponse.status>=500)return unavailable();
    const claims=await verifyResponse.json();
    if(!verifyResponse.ok||claims.aud!==env.GOOGLE_CLIENT_ID||!["accounts.google.com","https://accounts.google.com"].includes(claims.iss)||Number(claims.exp)<=Date.now()/1000||!(claims.email_verified===true||claims.email_verified==="true")||!claims.sub||!claims.email)return json({error:"Google returned an unverified or invalid account."},401);
    const cookie=await signInExternal(request,env,{provider:"google",subject:String(claims.sub),email:String(claims.email).toLowerCase(),displayName:String(claims.name||"")});
    const headers=new Headers({location:url.origin+"/"});
    headers.append("set-cookie",cookie);headers.append("set-cookie",oauthStateCookie("",0));
    return new Response(null,{status:302,headers});
  }catch(error){if(dailyCapacity(error))return capacityResponse();if(String(error?.message||"")==="This identity is already linked to another DIAMOND account. Sign in to that account first.")return json({error:"This identity is already linked to another DIAMOND account. Sign in to that account first."},409);return unavailable();}
}
