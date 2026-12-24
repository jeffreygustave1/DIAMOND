import {currentMember,ensureGithubTables,githubConfigured,githubErrorResponse} from "./_shared.js";

export async function onRequestGet({request,env}){
  try{
    if(!githubConfigured(env))return Response.json({configured:false,connected:false},{headers:{"cache-control":"no-store"}});
    const {userId}=await currentMember(request,env);
    await ensureGithubTables(env);
    const connection=await env.DB.prepare("SELECT login,connected_at FROM github_connections WHERE user_id=?").bind(userId).first();
    return Response.json({configured:true,connected:!!connection,login:connection?.login||"",connectedAt:connection?.connected_at||""},{headers:{"cache-control":"no-store"}});
  }catch(error){return githubErrorResponse(error)}
}
