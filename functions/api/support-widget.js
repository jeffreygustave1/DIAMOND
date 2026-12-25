import {ENABLE,json,publicOrigin,siteId,readBody,quota,answerPublic,answerAssistant,allowVisitor,watchdogDisplay,assertionExpiration} from "./_support-site.js";
export async function onRequest({request,env}){
 if(!ENABLE(env))return json({error:"Widget not active."},503);
 const url=new URL(request.url),id=url.searchParams.get("site"),origin=request.headers.get("Origin");
 if(!siteId(id)||!origin||publicOrigin(origin)!==origin)return json({error:"Origin not authorized."},403);
 try{
 const site=await env.SUPPORT_DB.prepare("SELECT id,origin,name,theme,faq,access,public_key,escalation,placement,mount_id,kind,context,views,stay_mounted,share_view,watchdog_display FROM support_sites WHERE id=? AND verified=1 AND enabled=1").bind(id).first();
 if(!site||site.origin!==origin)return json({error:"Origin not authorized."},403);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST","Access-Control-Allow-Headers":"content-type","Access-Control-Max-Age":"300","Vary":"Origin"}});
 if(request.method!=="POST")return json({error:"POST required."},405,origin);
 const body=await readBody(request,10000);
 if(site.kind==="watchdog"){if(body.action!=="watchdog-config"||site.access!=="host-member"||!await allowVisitor(site,body.assertion))return json({error:"Verified host member required."},401,origin);const expiresAt=assertionExpiration(body.assertion);if(expiresAt<=Date.now())return json({error:"Host membership assertion expired."},401,origin);return json({kind:"watchdog",displayMode:watchdogDisplay(site.watchdog_display)||"inline",placement:site.placement||"bottom-right",mountId:site.mount_id||"",expiresAt},200,origin)}
 if(body.action==="config")return json({name:site.name,theme:site.theme,access:site.access,escalation:site.escalation||"",placement:site.placement||"bottom-right",mountId:site.mount_id||"",kind:site.kind||"support",views:site.kind==="assistant"?JSON.parse(site.views||"{}"):null,stayMounted:site.stay_mounted===1,shareView:site.share_view===1},200,origin);
 if(body.action!=="ask"||typeof body.question!=="string"||!body.question.trim()||body.question.length>500)return json({error:"Invalid question."},400,origin);
 if(!await allowVisitor(site,body.assertion))return json({error:"Sign in to this website before using support."},401,origin);
 if(typeof env.ASSISTANT?.fetch!=="function")return json({error:"Canonical DiamondChat service unavailable."},503,origin);
 if(!await quota(env.SUPPORT_DB,site.id))return json({error:"Support widget quota reached. Try later."},429,origin);
 const answer=site.kind==="assistant"?await answerAssistant(site,body.question,body.history,body.view,env.ASSISTANT):await answerPublic(site,body.question,env.ASSISTANT);if(!answer)return json({error:site.kind==="assistant"?"Diamond is temporarily unable to answer. Please try again.":"No verified FAQ selection available. Contact the website owner."},503,origin);
 return json(answer,200,origin);
 }catch{return json({error:"Widget unavailable."},503)}
}
