import {getSession} from "../_auth.js";

const reply=(data,status=200,headers={})=>new Response(JSON.stringify(data),{
  status,
  headers:{
    "content-type":"application/json; charset=utf-8",
    "cache-control":"no-store",
    ...headers
  }
});

export async function onRequestGet({request,env}){
  if(!env.DB)return reply({error:"Account storage is unavailable."},503);
  try{
    const session=await getSession(request,env);
    if(!session?.user_id)return reply({error:"Sign in to export your account data."},401);

    const ownerId=session.owner_id;
    const account=await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(session.user_id).first();
    const [conversations,library]=await Promise.all([
      env.DB.prepare("SELECT id,title,created_at,updated_at FROM conversations WHERE owner_id=? ORDER BY updated_at DESC LIMIT 100").bind(ownerId).all(),
      env.DB.prepare("SELECT id,title,content,created_at,updated_at FROM library_items WHERE owner_id=? ORDER BY updated_at DESC LIMIT 100").bind(ownerId).all()
    ]);

    const conversationRows=conversations.results||[];
    const messagesByConversation=await Promise.all(conversationRows.map(async conversation=>{
      const result=await env.DB.prepare("SELECT role,content,created_at FROM messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 500").bind(conversation.id).all();
      return {...conversation,messages:result.results||[]};
    }));

    const payload={
      product:"DIAMOND",
      exportVersion:1,
      exportedAt:new Date().toISOString(),
      account:{email:account?.email||""},
      limits:{conversations:100,messagesPerConversation:500,libraryItems:100},
      conversations:messagesByConversation,
      library:library.results||[]
    };
    const body=JSON.stringify(payload,null,2);
    return new Response(body,{
      status:200,
      headers:{
        "content-type":"application/json; charset=utf-8",
        "content-disposition":'attachment; filename="diamond-account-export.json"',
        "cache-control":"no-store",
        "x-content-type-options":"nosniff"
      }
    });
  }catch{
    return reply({error:"Your account data could not be exported. Please try again."},500);
  }
}
