import {getSessionOwner} from "./_auth.js";

const reply=(data,status=200)=>new Response(JSON.stringify(data),{
  status,
  headers:{
    "content-type":"application/json; charset=utf-8",
    "cache-control":"no-store"
  }
});

export async function onRequestGet({request,env}){
  if(!env.DB)return reply({error:"Conversation search is unavailable."},503);
  const ownerId=await getSessionOwner(request,env);
  if(!ownerId)return reply({error:"Your workspace session expired. Refresh the page to start a new workspace."},401);
  const query=String(new URL(request.url).searchParams.get("q")||"").trim().replace(/\s+/g," ").slice(0,100);
  if(query.length<2)return reply({error:"Enter at least two characters to search."},400);
  try{
    const rows=await env.DB.prepare(`
      SELECT c.id,c.title,c.updated_at,
        (SELECT substr(m.content,1,180)
         FROM messages m
         WHERE m.conversation_id=c.id AND instr(lower(m.content),lower(?))>0
         ORDER BY m.created_at DESC LIMIT 1) AS snippet
      FROM conversations c
      WHERE c.owner_id=?
        AND (
          instr(lower(c.title),lower(?))>0
          OR EXISTS(
            SELECT 1 FROM messages m
            WHERE m.conversation_id=c.id AND instr(lower(m.content),lower(?))>0
          )
        )
      ORDER BY c.updated_at DESC
      LIMIT 30
    `).bind(query,ownerId,query,query).all();
    return reply({query,results:rows.results||[]});
  }catch{
    return reply({error:"Conversation search could not be completed."},500);
  }
}
