import {ENABLE,json,owner,config,placementConfig,challenge,siteId,readBody,verifyDns} from "./_support-site.js";
export async function onRequest({request,env}){
 if(!ENABLE(env))return json({error:"Website registrations are not active yet. No site or widget has been enabled."},503);
 try{
 const uid=await owner(request,env);if(!uid)return json({error:"Member sign-in required."},401);
 const url=new URL(request.url);
 if(request.method==="GET"){const result=await env.DB.prepare("SELECT id,origin,name,theme,challenge,challenge_expires,verified,enabled,faq,access,public_key,escalation,placement,mount_id FROM support_sites WHERE owner_id=? ORDER BY created_at DESC LIMIT 3").bind(uid).all();return json({sites:result.results||[]})}
 if(request.method!=="POST"||request.headers.get("Origin")!==url.origin)return json({error:"Same-origin member action required."},403);
 const body=await readBody(request);
 if(body.action==="register"){
 const c=config(body);if(!c)return json({error:"Enter an HTTPS website origin, name and 1–10 public FAQ entries."},400);
 const id=crypto.randomUUID(),proof=challenge(),expires=new Date(Date.now()+86400000).toISOString();
 const record=await env.DB.prepare("INSERT INTO support_sites (id,owner_id,origin,name,theme,faq,access,public_key,escalation,placement,mount_id,challenge,challenge_expires,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM support_sites WHERE owner_id=?)<3 RETURNING id").bind(id,uid,c.origin,c.name,c.theme,JSON.stringify(c.faq),c.access,c.publicKey,c.escalation,c.placement,c.mountId,proof,expires,new Date().toISOString(),uid).first();
 if(!record)return json({error:"Registration limit reached (3 sites)."},409);
 return json({id,origin:c.origin,challenge:proof,challenge_expires:expires},201);
 }
 if(!siteId(body.id))return json({error:"Invalid site."},400);
 const site=await env.DB.prepare("SELECT * FROM support_sites WHERE id=? AND owner_id=?").bind(body.id,uid).first();
 if(!site)return json({error:"Site not found."},404);
 if(body.action==="verify"){
 if(Date.parse(site.challenge_expires)<=Date.now())return json({error:"Expired challenge. Create a new challenge."},400);
 if(!await verifyDns(site))return json({error:"Expected DNS TXT proof was not found. No widget was enabled."},409);
 await env.DB.prepare("UPDATE support_sites SET verified=1,enabled=1 WHERE id=? AND owner_id=? AND challenge=?").bind(site.id,uid,site.challenge).run();return json({verified:true});
 }
 if(body.action==="renew"){const proof=challenge(),expires=new Date(Date.now()+86400000).toISOString();await env.DB.prepare("UPDATE support_sites SET challenge=?,challenge_expires=?,verified=0,enabled=0 WHERE id=? AND owner_id=?").bind(proof,expires,site.id,uid).run();return json({challenge:proof,challenge_expires:expires})}
 if(body.action==="placement"){const p=placementConfig(body);await env.DB.prepare("UPDATE support_sites SET placement=?,mount_id=? WHERE id=? AND owner_id=?").bind(p.placement,p.mountId,site.id,uid).run();return json({updated:true})}
 if(body.action==="disable"){await env.DB.prepare("UPDATE support_sites SET enabled=0 WHERE id=? AND owner_id=?").bind(site.id,uid).run();return json({disabled:true})}
 if(body.action==="delete"){await env.DB.prepare("DELETE FROM support_sites WHERE id=? AND owner_id=?").bind(site.id,uid).run();return json({deleted:true})}
 return json({error:"Unknown action."},400);
 }catch{return json({error:"Registration unavailable or request invalid. No result was assumed."},503)}
}
