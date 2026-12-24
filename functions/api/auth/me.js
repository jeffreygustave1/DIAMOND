import {getSession} from "../_auth.js";
import {readPremiumMembership,premiumCapabilities} from "../_premium.js";
import {json} from "./_shared.js";

export async function onRequestGet({request,env}){
  try{
    const session=await getSession(request,env);
    if(!session?.user_id)return json({authenticated:false,workspace:"guest",membership:premiumCapabilities(env)});
    const user=await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(session.user_id).first();
    if(!user)return json({authenticated:false,workspace:"guest",membership:premiumCapabilities(env)});
    const linked=[];
    try{
      const diamond=await env.DB.prepare("SELECT diamond_id FROM diamond_identity_links WHERE user_id=?").bind(session.user_id).first();
      if(diamond?.diamond_id)linked.push({provider:"diamond",identifier:diamond.diamond_id});
    }catch{}
    try{
      const rows=await env.DB.prepare("SELECT provider,provider_email FROM identity_links WHERE user_id=?").bind(session.user_id).all();
      for(const row of rows.results||[])linked.push({provider:String(row.provider),identifier:String(row.provider_email||"")});
    }catch{}
    let profile=null;
    try{profile=await env.DB.prepare("SELECT display_name,profile_picture FROM user_profiles WHERE user_id=?").bind(session.user_id).first();}catch{}
    let identity=null;
    try{identity=await env.DB.prepare("SELECT diamond_id FROM diamond_identity_links WHERE user_id=?").bind(session.user_id).first();}catch{}
    const membership=await readPremiumMembership(env,session,Date.now(),new URL(request.url).origin);
    return json({authenticated:true,membership,email:identity?.diamond_id?null:user.email,diamondId:identity?.diamond_id||null,provider:identity?"diamond":"email",profile,linkedAccounts:linked});
  }catch{
    return json({error:"Could not read account session."},500);
  }
}
