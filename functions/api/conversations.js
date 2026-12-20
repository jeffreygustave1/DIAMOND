import {getSessionOwner} from "./_auth.js";
import {sameOrigin} from "./auth/_shared.js";

const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});

export async function onRequestGet({request,env}) {
  if(!env.DB) return reply({error:"Conversation storage is not configured."},503);
  const params=new URL(request.url).searchParams;
  const id=params.get("id");
  const ownerId=await getSessionOwner(request,env);
  if(!ownerId) return reply({error:"Your guest session expired. Refresh the page to start a new workspace."},401);
  if(id){
    const conversation=await env.DB.prepare("SELECT id,title,created_at,updated_at FROM conversations WHERE id=? AND owner_id=?").bind(id,ownerId).first();
    if(!conversation) return reply({error:"Conversation not found."},404);
    const rows=await env.DB.prepare("SELECT role,content,created_at FROM messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 500").bind(id).all();
    return reply({conversation,messages:rows.results||[]});
  }
  const rows=await env.DB.prepare("SELECT id,title,created_at,updated_at FROM conversations WHERE owner_id=? ORDER BY updated_at DESC LIMIT 100").bind(ownerId).all();
  return reply({conversations:rows.results||[]});
}

export async function onRequestDelete({request,env}) {
  if(!sameOrigin(request)) return reply({error:"Request origin could not be verified."},403);
  if(!env.DB) return reply({error:"Conversation storage is not configured."},503);
  const ownerId=await getSessionOwner(request,env);
  if(!ownerId) return reply({error:"Your workspace session expired. Sign in again."},401);
  const id=new URL(request.url).searchParams.get("id")||"";
  if(!id||id.length>80) return reply({error:"A valid conversation ID is required."},400);
  const existing=await env.DB.prepare("SELECT id FROM conversations WHERE id=? AND owner_id=?").bind(id,ownerId).first();
  if(!existing) return reply({error:"Conversation not found."},404);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM messages WHERE conversation_id=?").bind(id),
    env.DB.prepare("DELETE FROM conversations WHERE id=? AND owner_id=?").bind(id,ownerId)
  ]);
  return reply({ok:true,deleted:true,id});
}

export async function onRequestPatch({request,env}) {
  if(!sameOrigin(request)) return reply({error:"Request origin could not be verified."},403);
  if(!env.DB) return reply({error:"Conversation storage is not configured."},503);
  const ownerId=await getSessionOwner(request,env);
  if(!ownerId) return reply({error:"Your workspace session expired. Sign in again."},401);
  let body;
  try { body=await request.json(); } catch { return reply({error:"A valid JSON request is required."},400); }
  const id=String(body.id||"");
  const title=String(body.title||"").replace(/\s+/g," ").trim();
  if(!id||id.length>80||!title||title.length>72) return reply({error:"Enter a conversation title of 1 to 72 characters."},400);
  const result=await env.DB.prepare("UPDATE conversations SET title=?,updated_at=? WHERE id=? AND owner_id=?")
    .bind(title,new Date().toISOString(),id,ownerId).run();
  if(!result.meta?.changes) return reply({error:"Conversation not found."},404);
  return reply({ok:true,id,title});
}
