import {getSession,createGuestSession,sessionCookie} from "./_auth.js";
export async function onRequestGet({request,env}){
  const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...extra}});
  try{
    if(env.DB){
      const session=await getSession(request,env);
      if(session?.user_id){
        const user=await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(session.user_id).first();
        if(user)return json({ok:true,workspace:"member",authenticated:true,email:user.email});
      }
      if(session)return json({ok:true,workspace:"guest",authenticated:false});
    }
    let created;
    if(env.DB){
      try{created=await createGuestSession(env);}
      catch{created=null;}
    }
    if(!created){
      const bytes=crypto.getRandomValues(new Uint8Array(32));
      let binary="";for(const b of bytes)binary+=String.fromCharCode(b);
      const token=btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
      created={ownerId:"guest:"+token,token};
    }
    return json({ok:true,workspace:"guest",authenticated:false,notice:"This is a guest workspace. Clearing browser cookies will end access to it."},200,{"set-cookie":sessionCookie(created.token)});
  }catch(error){
    if(/D1_ERROR|row read limit|free tier daily/i.test(String(error?.message||error))){
      return json({error:"DIAMOND's Cloudflare workspace database has reached its daily limit. Try again after the quota resets or ask the workspace owner to upgrade the database plan."},503);
    }
    return json({error:"A private workspace session could not be created."},500);
  }
}
