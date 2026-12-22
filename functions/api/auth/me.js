import {getSession} from "../_auth.js";
import {json} from "./_shared.js";
export async function onRequestGet({request,env}){
  try{
    const s=await getSession(request,env);
    if(!s)return json({authenticated:false,workspace:"guest"});
    if(!s.user_id)return json({authenticated:false,workspace:"guest"});
    const user=await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(s.user_id).first();
    if(!user)return json({authenticated:false,workspace:"guest"});
    let identity = null;
    try { identity = await env.DB.prepare("SELECT diamond_id FROM diamond_identity_links WHERE user_id=?").bind(s.user_id).first(); } catch {}
    return json({authenticated:true,email:identity ? null : user.email,diamondId:identity?.diamond_id||null,provider:identity?"diamond":"email"});
  }catch{return json({error:"Could not read account session."},500);}
}
