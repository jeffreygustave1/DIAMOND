import {getSession} from "./_auth.js";
const max=8192, maxImage=4*1024*1024;
const headers={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
const fail=(code,error,status=503)=>Response.json({completed:false,code,error},{status,headers});
const ready=env=>env?.IMAGE_GENERATION_ENABLED==="true"&&env?.IMAGE_GENERATION_FREE_PLAN_VERIFIED==="workers-free-no-overage"&&typeof env?.ASSISTANT?.fetch==="function"&&typeof env?.IMAGE_TOOL_SECRET==="string"&&env.IMAGE_TOOL_SECRET.length>=32;
async function bodyBytes(request,limit){if(!request.body||Number(request.headers.get("content-length")||0)>limit)throw Error("bad size");const r=request.body.getReader();let n=0,parts=[];try{while(true){const {value,done}=await r.read();if(done)break;n+=value.byteLength;if(n>limit)throw Error("bad size");parts.push(value)}const out=new Uint8Array(n);let at=0;for(const part of parts){out.set(part,at);at+=part.byteLength}return out}finally{try{r.cancel().catch(()=>{})}catch{}r.releaseLock()}}
const hex=bytes=>[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
const ownerHash=async(secret,userId)=>{const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return hex(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode("diamond-image-owner:"+userId)))};
const signature=async(secret,raw)=>{const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return hex(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(raw)))};
export async function onRequestPost({request,env}){
 if(request.headers.get("origin")!==new URL(request.url).origin||request.headers.get("sec-fetch-site")==="cross-site")return fail("IMAGE_FORBIDDEN","Submit image requests from your DIAMOND workspace.",403);
 // Crucially, disabled deployment makes no session/DB read or inference.
 if(!ready(env))return fail("IMAGE_PROVIDER_DISABLED","Image generation is not enabled in this deployment. No image was generated.");
 let body;try{body=JSON.parse(new TextDecoder().decode(await bodyBytes(request,max)))}catch{return fail("IMAGE_BAD_REQUEST","Invalid image request.",400)}
 const prompt=typeof body?.prompt==="string"?body.prompt.trim():"",operationId=body?.operationId;
 if(body?.action!=="image.generate"||body?.approved!==true||!(/^[0-9a-f-]{36}$/.test(operationId||""))||!prompt||prompt.length>2048||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(prompt))return fail("IMAGE_BAD_REQUEST","Describe the image and explicitly approve generation.",400);
 const session=await getSession(request,env);
 if(!session?.user_id||session.owner_id!==session.user_id)return fail("MEMBER_SESSION_UNVERIFIED","Sign in to your DIAMOND member account before generating images.",401);
 const raw=JSON.stringify({action:"image.generate",approved:true,operationId,prompt,owner:await ownerHash(env.IMAGE_TOOL_SECRET,session.user_id),issuedAt:Date.now()});
 let res;try{res=await env.ASSISTANT.fetch("https://diamond-core-internal/image-generate",{method:"POST",headers:{"content-type":"application/json","x-diamond-host-context":"diamondchat-image","x-diamond-image-signature":await signature(env.IMAGE_TOOL_SECRET,raw)},body:raw})}catch{return fail("IMAGE_PROVIDER_UNAVAILABLE","Image generation is temporarily unavailable. No image was returned.")}
 if(!res.ok){let code="",error="Image generation did not complete. No image was returned.";try{const b=JSON.parse(new TextDecoder().decode(await bodyBytes(res,2048)));if(/^IMAGE_[A-Z_]{3,50}$/.test(b.code||""))code=b.code;if(typeof b.error==="string"&&b.error.length<300)error=b.error}catch{}return fail(code||"IMAGE_PROVIDER_UNAVAILABLE",error,[400,401,403,422,429,503].includes(res.status)?res.status:503)}
 if(res.headers.get("content-type")!=="image/jpeg"||res.headers.get("x-diamond-image-model")!=="@cf/black-forest-labs/flux-1-schnell")return fail("IMAGE_INVALID_OUTPUT","The shared image service returned an unsupported result.");
 let bytes;try{bytes=await bodyBytes(res,maxImage)}catch{return fail("IMAGE_INVALID_OUTPUT","The image exceeded the supported size.")}
 if(bytes.length<32||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return fail("IMAGE_INVALID_OUTPUT","No valid JPEG was returned.");
 return new Response(bytes,{headers:{...headers,"content-type":"image/jpeg","content-disposition":"inline; filename=diamond-image.jpg","x-diamond-image-model":res.headers.get("x-diamond-image-model")}});
}
