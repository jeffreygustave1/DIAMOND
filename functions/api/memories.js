import {getSession} from "./_auth.js";
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
async function ensureTable(env){
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS user_memories (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)").run();
}
export async function onRequestGet({request,env}){
  if(!env.DB)return json({error:"Memory storage is unavailable."},503);
  const session=await getSession(request,env);
  if(!session?.user_id)return json({error:"Create or sign in to an account to save memories."},401);
  const ownerId=session.user_id;
  await ensureTable(env);
  const rows=await env.DB.prepare("SELECT id,content,created_at,updated_at FROM user_memories WHERE owner_id=? ORDER BY updated_at DESC LIMIT 100").bind(ownerId).all();
  return json({memories:rows.results||[]});
}
export async function onRequestPost({request,env}){
  try{
    if(!env.DB)return json({error:"Memory storage is unavailable."},503);
    const session=await getSession(request,env);
    if(!session?.user_id)return json({error:"Create or sign in to an account to save memories."},401);
    const ownerId=session.user_id;
    const body=await request.json(),content=String(body.content||"").trim();
    if(!content)return json({error:"Enter a memory to save."},400);
    if(content.length>1800)return json({error:"Each memory must be 1,800 characters or fewer."},413);
    await ensureTable(env);
    const now=new Date().toISOString(),id=crypto.randomUUID();
    await env.DB.prepare("INSERT INTO user_memories (id,owner_id,content,created_at,updated_at) VALUES (?,?,?,?,?)").bind(id,ownerId,content,now,now).run();
    return json({ok:true,memory:{id,content,created_at:now,updated_at:now}},201);
  }catch{return json({error:"Could not save that memory."},500);}
}
export async function onRequestDelete({request,env}){
  try{
    if(!env.DB)return json({error:"Memory storage is unavailable."},503);
    const session=await getSession(request,env);
    if(!session?.user_id)return json({error:"Create or sign in to an account to save memories."},401);
    const ownerId=session.user_id;
    const body=await request.json(),id=String(body.id||"");
    if(!id)return json({error:"Choose a memory to delete."},400);
    await ensureTable(env);
    const result=await env.DB.prepare("DELETE FROM user_memories WHERE id=? AND owner_id=?").bind(id,ownerId).run();
    return json({ok:true,deleted:!!result.meta?.changes});
  }catch{return json({error:"Could not delete that memory."},500);}
}
