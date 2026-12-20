export async function onRequestGet({ request, env }) {
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
  if(!env.DB) return json({error:"Conversation storage is not configured."},503);
  const params=new URL(request.url).searchParams;
  const id=params.get("id");
  const ownerId=params.get("ownerId")||"";
  if(!/^[a-f0-9-]{36}$/i.test(ownerId)) return json({error:"This browser session is not initialized."},400);
  if(id){
    const conversation=await env.DB.prepare("SELECT id,title,created_at,updated_at FROM conversations WHERE id=? AND owner_id=?").bind(id,ownerId).first();
    if(!conversation) return json({error:"Conversation not found."},404);
    const rows=await env.DB.prepare("SELECT role,content,created_at FROM messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 500").bind(id).all();
    return json({conversation,messages:rows.results||[]});
  }
  const rows=await env.DB.prepare("SELECT id,title,created_at,updated_at FROM conversations WHERE owner_id=? ORDER BY updated_at DESC LIMIT 100").bind(ownerId).all();
  return json({conversations:rows.results||[]});
}
