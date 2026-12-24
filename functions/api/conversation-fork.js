import {getSession} from "./_auth.js";
export async function onRequestPost({request,env}){
 const json=(value,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
 try{
 if(request.headers.get("Origin")!==new URL(request.url).origin)return json({error:"Same-origin action required."},403);
 const session=await getSession(request,env);if(!session?.user_id||!session.owner_id)return json({error:"Sign in to edit a saved conversation."},401);
 if(Number(request.headers.get("content-length")||0)>100000||!request.body)return json({error:"Edit request too large."},413);
 const reader=request.body.getReader();let bytes=0,raw="";const decoder=new TextDecoder();
 try{while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>100000)return json({error:"Edit request too large."},413);raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}
 const body=JSON.parse(raw);
 const source=body.sourceId,index=body.turnIndex,original=body.originalText;
 if(typeof source!=="string"||!source||source.length>80||!Number.isInteger(index)||index<0||index>100||typeof original!=="string")return json({error:"Select a supported user message to edit."},400);
 const owner=session.owner_id,owned=await env.DB.prepare("SELECT id,title FROM conversations WHERE id=? AND owner_id=?").bind(source,owner).first();
 if(!owned)return json({error:"Conversation not found."},404);
 const rows=(await env.DB.prepare("SELECT role,content,created_at FROM messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 101").bind(source).all()).results||[];
 const selected=rows[index];if(!selected||selected.role!=="user"||selected.content!==original)return json({error:"The saved turn differs from this view. Reload the conversation and try editing again."},409);
 const prefix=rows.slice(0,index),id=crypto.randomUUID(),now=new Date().toISOString(),title=("Edited: "+String(owned.title||"conversation")).slice(0,72);
 const work=[env.DB.prepare("INSERT INTO conversations (id,title,owner_id,created_at,updated_at) VALUES (?,?,?,?,?)").bind(id,title,owner,now,now)];
 for(const m of prefix)work.push(env.DB.prepare("INSERT INTO messages (id,conversation_id,role,content,created_at) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(),id,m.role,m.content,m.created_at));
 await env.DB.batch(work);
 return json({id,title,messages:prefix.map(m=>({role:m.role,text:m.content}))},201);
 }catch{return json({error:"Could not create an edited conversation branch. The original is unchanged."},503)}
}
