import {json} from "./_shared.js";
import {signInExternal,oauthStateCookie,readOAuthState,randomState,base64url,decodeBase64url,readJwtPart} from "./_external.js";

function pemBytes(value){
  return Uint8Array.from(atob(value.replace(/\\n/g,"\n").replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"")),char=>char.charCodeAt(0));
}
async function clientSecret(env){
  const now=Math.floor(Date.now()/1000);
  const head=base64url(JSON.stringify({alg:"ES256",kid:env.APPLE_KEY_ID}));
  const body=base64url(JSON.stringify({iss:env.APPLE_TEAM_ID,iat:now,exp:now+300,aud:"https://appleid.apple.com",sub:env.APPLE_CLIENT_ID}));
  const input=head+"."+body;
  const key=await crypto.subtle.importKey("pkcs8",pemBytes(env.APPLE_PRIVATE_KEY),{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
  const signature=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(input));
  return input+"."+base64url(signature);
}
async function verifiedClaims(token,clientId,nonce){
  const parts=String(token||"").split(".");
  if(parts.length!==3)throw new Error("Apple returned an invalid identity token.");
  const header=readJwtPart(parts[0]),claims=readJwtPart(parts[1]);
  if(header.alg!=="RS256"&&header.alg!=="ES256")throw new Error("Apple used an unsupported identity signature.");
  const keyResponse=await fetch("https://appleid.apple.com/auth/keys",{cache:"no-store"});
  if(!keyResponse.ok)throw new Error("Apple identity keys could not be loaded.");
  const keySet=await keyResponse.json(),jwk=(keySet.keys||[]).find(item=>item.kid===header.kid&&item.kty===header.kty);
  if(!jwk)throw new Error("Apple identity key was not found.");
  const algorithm=header.alg==="RS256"?{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}:{name:"ECDSA",namedCurve:"P-256"};
  const verifyAlgorithm=header.alg==="RS256"?{name:"RSASSA-PKCS1-v1_5"}:{name:"ECDSA",hash:"SHA-256"};
  const publicKey=await crypto.subtle.importKey("jwk",jwk,algorithm,false,["verify"]);
  const valid=await crypto.subtle.verify(verifyAlgorithm,publicKey,decodeBase64url(parts[2]),new TextEncoder().encode(parts[0]+"."+parts[1]));
  const audience=Array.isArray(claims.aud)?claims.aud:[claims.aud];
  if(!valid||claims.iss!=="https://appleid.apple.com"||!audience.includes(clientId)||Number(claims.exp)<=Date.now()/1000||claims.nonce!==nonce||!claims.sub)throw new Error("Apple identity could not be verified.");
  return claims;
}
async function handle(request,env,code,state,identityToken){
  if(!env.APPLE_CLIENT_ID||!env.APPLE_TEAM_ID||!env.APPLE_KEY_ID||!env.APPLE_PRIVATE_KEY)return json({error:"Apple sign-in is not configured for this deployment."},503);
  const saved=readOAuthState(request),[expectedState,nonce]=saved.split(".");
  if(!state||state!==expectedState||!nonce)return json({error:"Apple sign-in expired or could not be verified. Try again."},400);
  try{
    let idToken=identityToken;
    if(code){
      const response=await fetch("https://appleid.apple.com/auth/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:env.APPLE_CLIENT_ID,client_secret:await clientSecret(env),code,grant_type:"authorization_code",redirect_uri:new URL("/api/auth/apple",new URL(request.url).origin).href})});
      const tokens=await response.json();
      if(!response.ok||!tokens.id_token)throw new Error("Apple could not complete this sign-in.");
      idToken=tokens.id_token;
    }
    const claims=await verifiedClaims(idToken,env.APPLE_CLIENT_ID,nonce);
    const email=claims.email_verified===true||claims.email_verified==="true"?String(claims.email||"").toLowerCase():"";
    const cookie=await signInExternal(request,env,{provider:"apple",subject:String(claims.sub),email});
    const headers=new Headers({location:new URL("/",new URL(request.url).origin).href});
    headers.append("set-cookie",cookie);headers.append("set-cookie",oauthStateCookie("",0,"None"));
    return new Response(null,{status:302,headers});
  }catch(error){return json({error:error.message||"Apple sign-in failed."},503);}
}
export async function onRequestGet({request,env}){
  const url=new URL(request.url);
  if(!env.APPLE_CLIENT_ID||!env.APPLE_TEAM_ID||!env.APPLE_KEY_ID||!env.APPLE_PRIVATE_KEY)return json({error:"Apple sign-in is not configured for this deployment."},503);
  const code=url.searchParams.get("code");
  if(code)return handle(request,env,code,url.searchParams.get("state"),"");
  const state=randomState(),nonce=randomState();
  const authorize=new URL("https://appleid.apple.com/auth/authorize");
  authorize.search=new URLSearchParams({client_id:env.APPLE_CLIENT_ID,redirect_uri:url.origin+"/api/auth/apple",response_type:"code",response_mode:"query",scope:"name email",state:state,nonce}).toString();
  return new Response(null,{status:302,headers:{location:authorize.href,"set-cookie":oauthStateCookie(state+"."+nonce,600,"None")}});
}
export async function onRequestPost({request,env}){
  const form=await request.formData();
  return handle(request,env,String(form.get("code")||""),String(form.get("state")||""),String(form.get("id_token")||""));
}
