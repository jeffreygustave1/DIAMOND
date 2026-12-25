// Exact reviewed verifier extraction from DiamondSite commit 1df857802f832f9a7d547491f299d3e10d8a8363 community/oauth-bff.mjs.
// Canonical review candidate; issuer-owned build dependency still required before production.
export const ISSUER="https://diamondbot.pages.dev/api/auth";
const encoder=new TextEncoder();
const now=()=>Math.floor(Date.now()/1000);
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64=str=>{if(typeof str!=="string"||!str.length||!/^[A-Za-z0-9_-]+$/.test(str)||str.length%4===1)throw Error("encoding");return Uint8Array.from(atob(str.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-str.length%4)%4)),x=>x.charCodeAt(0));};
function parseToken(token){
 if(typeof token!=="string"||token.length>12000)throw Error("token");
 const parts=token.split(".");if(parts.length!==3)throw Error("shape");
 const decode=s=>JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(unb64(s)));
 return {parts,head:decode(parts[0]),claims:decode(parts[1]),sig:unb64(parts[2])};
}
export async function verifyIDToken(token,jwks,clientID,nonce,t=now()){
 const {parts,head,claims,sig}=parseToken(token);
 if(head?.alg!=="EdDSA"||typeof head.kid!=="string"||!head.kid||head.kid.length>256||head.crit||head.jku||head.x5u||head.jwk||sig.length!==64)throw Error("header");
 if(!Array.isArray(jwks?.keys)||jwks.keys.length>20)throw Error("keys");
 const matches=jwks.keys.filter(k=>k?.kid===head.kid);
 if(matches.length!==1)throw Error("kid");
 const key=matches[0];if(key.kty!=="OKP"||key.crv!=="Ed25519"||key.d||key.alg&&key.alg!=="EdDSA"||key.use&&key.use!=="sig"||key.key_ops&&!key.key_ops.includes("verify")||unb64(key.x).length!==32)throw Error("key");
 const pub=await crypto.subtle.importKey("jwk",{kty:"OKP",crv:"Ed25519",x:key.x,ext:true},{name:"Ed25519"},false,["verify"]);
 if(!await crypto.subtle.verify({name:"Ed25519"},pub,sig,encoder.encode(parts[0]+"."+parts[1])))throw Error("signature");
 const aud=typeof claims?.aud==="string"?[claims.aud]:claims?.aud;
 const date=v=>Number.isSafeInteger(v)&&v>0;
 if(claims?.iss!==ISSUER||!Array.isArray(aud)||!aud.length||aud.some(x=>typeof x!=="string")||new Set(aud).size!==aud.length||!aud.includes(clientID)||(aud.length>1&&claims.azp!==clientID)||(claims.azp!==undefined&&claims.azp!==clientID)||claims.nonce!==nonce||typeof claims.sub!=="string"||!claims.sub||claims.sub.length>256||!date(claims.exp)||!date(claims.iat)||claims.exp<=t||claims.iat>t+30||claims.iat<t-600||claims.exp<=claims.iat||claims.exp-claims.iat>3600||(claims.nbf!==undefined&&(!date(claims.nbf)||claims.nbf>t+30)))throw Error("claims");
 return claims;
}
