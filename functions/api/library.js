import {getSession,getSessionOwner} from "./_auth.js";
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
export async function onRequestGet({request,env}) {
  if(!env.DB) return json({error:"Library storage is unavailable."},503);
  const ownerId=await getSessionOwner(request,env);
  if(!ownerId) return json({error:"Your guest session expired. Refresh the page to start a new workspace."},401);
  const rows=await env.DB.prepare("SELECT id,title,content,created_at,updated_at FROM library_items WHERE owner_id=? ORDER BY updated_at DESC LIMIT 100").bind(ownerId).all();
  return json({items:rows.results||[]});
}
export async function onRequestPost({request,env}) {
  try {
    if(!env.DB) return json({error:"Library storage is unavailable."},503);
    // Guest conversation is temporary. Creating new persistent notes requires
    // the existing server-verified member session. Legacy guest items remain
    // readable/deletable through their own existing cookie; never erase them.
    const session=await getSession(request,env);
    if(!session?.user_id||!session.owner_id)return json({error:"Sign in to save new Library notes. Existing guest notes can still be viewed or deleted."},401);
    const b=await request.json(), ownerId=session.owner_id, title=String(b.title||"").trim().slice(0,120), content=String(b.content||"").trim();
    if(!title||!content) return json({error:"A title and some content are required."},400);
    if(content.length>50000) return json({error:"Library entries must be under 50,000 characters."},413);
    const id=crypto.randomUUID(), now=new Date().toISOString();
    await env.DB.prepare("INSERT INTO library_items (id,owner_id,title,content,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(id,ownerId,title,content,now,now).run();
    return json({ok:true,item:{id,title,content,created_at:now,updated_at:now}},201);
  } catch { return json({error:"The library item could not be saved."},500); }
}
export async function onRequestDelete({request,env}) {
  try {
    if(!env.DB) return json({error:"Library storage is unavailable."},503);
    const b=await request.json(), ownerId=await getSessionOwner(request,env), id=String(b.id||"");
    if(!ownerId||!id) return json({error:"A valid item and active workspace are required."},400);
    const result=await env.DB.prepare("DELETE FROM library_items WHERE id=? AND owner_id=?").bind(id,ownerId).run();
    return json({ok:true,deleted:!!result.meta?.changes});
  } catch { return json({error:"The library item could not be deleted."},500); }
}
