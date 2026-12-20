import {getSessionOwner,createGuestSession,sessionCookie} from "./_auth.js";
export async function onRequestGet({request,env}){
  const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...extra}});
  if(!env.DB)return json({error:"Workspace storage is unavailable."},503);
  const ownerId=await getSessionOwner(request,env);
  if(ownerId)return json({ok:true,workspace:"guest"});
  try{
    const created=await createGuestSession(env);
    return json({ok:true,workspace:"guest" ,notice:"This is a guest workspace. Clearing browser cookies will end access to it."},200,{"set-cookie":sessionCookie(created.token)});
  }catch{return json({error:"A private guest session could not be created."},500)}
}
