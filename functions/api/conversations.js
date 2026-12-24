import {getSession} from "./_auth.js";
export async function onRequestGet({ request, env }) {
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
  if(!env.DB) return json({conversations:[],conversation:null,messages:[]});
  const params=new URL(request.url).searchParams;
  const id=params.get("id");
  const session=await getSession(request,env);
  if(!session?.user_id || !session.owner_id) return json({error:"Saved conversations are available only to signed-in members."},401);
  const ownerId=session.owner_id;
  if(id){
    const conversation=await env.DB.prepare("SELECT id,title,created_at,updated_at FROM conversations WHERE id=? AND owner_id=?").bind(id,ownerId).first();
    if(!conversation) return json({error:"Conversation not found."},404);
    const rows=await env.DB.prepare("SELECT role,content,created_at FROM messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 500").bind(id).all();
    return json({conversation,messages:rows.results||[]});
  }
  const rows=await env.DB.prepare("SELECT id,title,created_at,updated_at FROM conversations WHERE owner_id=? ORDER BY updated_at DESC LIMIT 100").bind(ownerId).all();
  return json({conversations:rows.results||[]});
}
