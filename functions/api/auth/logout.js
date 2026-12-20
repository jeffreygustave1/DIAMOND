import {getSession,expiredSessionCookie} from "../_auth.js";
import {json,sameOrigin} from "./_shared.js";
export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  try{const s=await getSession(request,env);if(s)await env.DB.prepare("DELETE FROM guest_sessions WHERE token_hash=?").bind(s.token_hash).run();return json({ok:true},200,{"set-cookie":expiredSessionCookie()});}
  catch{return json({error:"Could not sign out cleanly."},500);}
}
