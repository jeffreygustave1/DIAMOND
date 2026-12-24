// Premium access is derived only from an authenticated member session and a server-owned grant.
// Paid enrollment is disabled until the subscription provider and price are explicitly configured.
export const PREMIUM_MODES=Object.freeze(["think","intelligent","fast","creative","precise"]);
const ALL_MODES=Object.freeze(["auto",...PREMIUM_MODES]);
export function normalizeMode(value){
  const mode=typeof value==="string"?value.toLowerCase():"auto";
  return ALL_MODES.includes(mode)?mode:"auto";
}
export function premiumCapabilities(env,plan="free",status="inactive",validUntil=null){
  const premium=plan==="premium"&&status==="active";
  return {plan:premium?"premium":"free",status,validUntil:premium?validUntil:null,
    modes:premium?[...ALL_MODES]:["auto"],
    royes:premium&&typeof env?.ASSISTANT?.fetch==="function",
    voice:premium&&typeof env?.ASSISTANT?.fetch==="function"&&typeof env?.ROYES_REALTIME?.fetch==="function",
    codingWorker:premium&&typeof env?.ASSISTANT?.fetch==="function"&&typeof env?.ROYES_WORKER_SECRET==="string"&&/^[A-Za-z0-9_-]{32,256}$/.test(env.ROYES_WORKER_SECRET),
    checkoutAvailable:false};
}
export async function readPremiumMembership(env,session,now=Date.now()){
  if(!session?.user_id)return premiumCapabilities(env);
  if(!env?.DB)return premiumCapabilities(env,"free","unavailable");
  try{
    const grant=await env.DB.prepare("SELECT status,valid_until FROM premium_entitlements WHERE user_id=?").bind(session.user_id).first();
    if(grant?.status==="active"&&Number.isFinite(Date.parse(grant.valid_until))&&Date.parse(grant.valid_until)>now)
      return premiumCapabilities(env,"premium","active",grant.valid_until);
    return premiumCapabilities(env);
  }catch{return premiumCapabilities(env,"free","unavailable")}
}
export function premiumAccessError(membership){
  return membership.status==="unavailable"
    ? {status:503,code:"premium_unavailable",error:"Premium membership could not be verified. Auto chat is still available."}
    : {status:403,code:"premium_required",error:"DIAMOND Premium membership is required for this feature. Auto chat remains free."};
}
