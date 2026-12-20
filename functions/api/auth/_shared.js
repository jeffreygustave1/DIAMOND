import {hashSecret} from "../_auth.js";
const encoder=new TextEncoder();
export const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...extra}});
export function sameOrigin(request){
  const origin=request.headers.get("Origin");
  return !!origin && origin===new URL(request.url).origin;
}
export function decodeHex(hex){const out=new Uint8Array(hex.length/2);for(let i=0;i<out.length;i++)out[i]=parseInt(hex.slice(i*2,i*2+2),16);return out;}
export function toHex(bytes){return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");}
export async function passwordHash(password,saltHex){
  const salt=saltHex?decodeHex(saltHex):crypto.getRandomValues(new Uint8Array(16));
  const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:310000,hash:"SHA-256"},key,256);
  return {hash:toHex(bits),salt:toHex(salt)};
}
export function equalHex(a,b){
  if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
export async function rateLimit(request,env,email,scope){
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  const key=await hashSecret(scope+"|"+ip+"|"+email.toLowerCase());
  const now=new Date(),cutoff=new Date(now.getTime()-15*60*1000).toISOString(),stamp=now.toISOString();
  await env.DB.prepare("INSERT INTO auth_attempts (attempt_key,count,window_started_at) VALUES (?,1,?) ON CONFLICT(attempt_key) DO UPDATE SET count=CASE WHEN window_started_at<? THEN 1 ELSE count+1 END, window_started_at=CASE WHEN window_started_at<? THEN excluded.window_started_at ELSE window_started_at END").bind(key,stamp,cutoff,cutoff).run();
  const row=await env.DB.prepare("SELECT count FROM auth_attempts WHERE attempt_key=?").bind(key).first();
  return (row?.count||0)<=8;
}
export async function clearRateLimit(request,env,email,scope){
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  const key=await hashSecret(scope+"|"+ip+"|"+email.toLowerCase());
  await env.DB.prepare("DELETE FROM auth_attempts WHERE attempt_key=?").bind(key).run();
}
export function accountCookie(token){return "diamond_guest="+token+"; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax";}
