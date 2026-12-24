// Test-only billing boundary. A private service must implement the actual StripeClient integration.
export const SANDBOX_EVENTS=new Set(["checkout.session.completed","checkout.session.async_payment_succeeded",
  "customer.subscription.created","customer.subscription.updated","customer.subscription.deleted",
  "invoice.paid","invoice.payment_failed","charge.refunded","charge.dispute.created","radar.early_fraud_warning.created"]);
const enc=new TextEncoder();
export const json=(data,status=200)=>Response.json(data,{status,headers:{"cache-control":"no-store"}});
export function testBillingConfigured(env){
  return env?.ROYES_BILLING_TEST_ENABLED==="true"&&env?.ROYES_TEST_DB_ISOLATED==="true"
    &&/^https:\/\/[a-z0-9-]+\.diamondchat\.pages\.dev$/.test(env.ROYES_BILLING_TEST_ORIGIN||"")
    &&/^price_[A-Za-z0-9]+$/.test(env.ROYES_BILLING_TEST_PRICE||"")
    &&/^whsec_[A-Za-z0-9_-]{16,}$/.test(env.ROYES_BILLING_TEST_WEBHOOK_SECRET||"")
    &&typeof env.ROYES_BILLING_TEST?.fetch==="function";
}
export async function stripeSignatureValid(raw,header,secret,now=Date.now()){
  if(typeof header!=="string"||header.length>2500)return false;
  const parts=header.split(",").map(part=>part.trim());
  const times=parts.filter(part=>part.startsWith("t=")).map(part=>part.slice(2));
  if(times.length!==1||!/^\d{1,20}$/.test(times[0]))return false;
  const timestamp=Number(times[0]);if(!Number.isSafeInteger(timestamp)||Math.abs(now/1000-timestamp)>300)return false;
  const signatures=parts.filter(part=>part.startsWith("v1=")).map(part=>part.slice(3)).filter(x=>/^[a-f0-9]{64}$/i.test(x));
  if(!signatures.length)return false;
  const prefix=enc.encode(times[0]+"."),message=new Uint8Array(prefix.length+raw.byteLength);
  message.set(prefix);message.set(raw,prefix.length);
  const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const expected=[...new Uint8Array(await crypto.subtle.sign("HMAC",key,message))].map(x=>x.toString(16).padStart(2,"0")).join("");
  let match=0;for(const signature of signatures){let diff=0;const normal=signature.toLowerCase();for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^normal.charCodeAt(i);match|=Number(diff===0)}
  return !!match;
}
export async function readBoundedRaw(request,limit=128*1024){
  if(Number(request.headers.get("content-length")||0)>limit||!request.body)return null;
  const reader=request.body.getReader();let count=0;const chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){await reader.cancel();return null}chunks.push(value)}
    const result=new Uint8Array(count);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.byteLength}return result;
  }finally{try{reader.releaseLock()}catch{}}
}
export function testCheckoutUrl(value){
  try{const url=new URL(value);return url.origin==="https://checkout.stripe.com"&&!url.username&&!url.password&&url.pathname.startsWith("/c/pay/")?url.href:null}catch{return null}
}
