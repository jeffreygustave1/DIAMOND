import {getSession} from "../_auth.js";
import {json} from "./_shared.js";

export async function onRequestGet({request,env}){
  try{
    const premiumCheck=new URL(request.url).searchParams.get("scope")==="premium-check";
    const session=await getSession(request,env,{strict:premiumCheck});
    if(!session?.user_id)return json({authenticated:false,workspace:"guest"});
    const user=await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(session.user_id).first();
    if(!user)return json({authenticated:false,workspace:"guest"});
    const linked=[];
    let identity=null;
    try{
      identity=await env.DB.prepare("SELECT sub,diamond_id FROM diamond_identity_links WHERE user_id=?").bind(session.user_id).first();
      if(identity?.diamond_id)linked.push({provider:"diamond",identifier:identity.diamond_id});
    }catch{}
    // Only a verified, persisted DIAMOND subject can resolve a private owner grant.
    // Missing schema, unavailable storage, and unlinked accounts fail closed.
    let premium=false;
    if(identity?.sub){
      try{
        const grant=await env.DB.prepare("SELECT 1 AS premium FROM diamond_owner_premium_grants WHERE sub=?").bind(identity.sub).first();
        premium=grant?.premium===1;
      }catch{}
    }
    // Frequent foreground-call checks need only the same authenticated account
    // identity and current grant. Do not fetch profile photos or linked metadata.
    if(premiumCheck)return json({authenticated:true,email:identity?.diamond_id?null:user.email,diamondId:identity?.diamond_id||null,entitlements:{premium}});
    try{
      const rows=await env.DB.prepare("SELECT provider,provider_email FROM identity_links WHERE user_id=?").bind(session.user_id).all();
      for(const row of rows.results||[])linked.push({provider:String(row.provider),identifier:String(row.provider_email||"")});
    }catch{}
    let profile=null;
    try{profile=await env.DB.prepare("SELECT display_name,profile_picture FROM user_profiles WHERE user_id=?").bind(session.user_id).first();}catch{}
    return json({authenticated:true,email:identity?.diamond_id?null:user.email,diamondId:identity?.diamond_id||null,provider:identity?"diamond":"email",profile,linkedAccounts:linked,entitlements:{premium}});
  }catch{
    return json({error:"Could not read account session."},500);
  }
}
