import {sameOrigin} from "../auth/_shared.js";
import {decryptGithubToken,currentMember,ensureGithubTables,githubErrorResponse} from "./_shared.js";

function json(data,status=200){
  return Response.json(data,{status,headers:{"cache-control":"no-store"}});
}

export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  try{
    const {userId}=await currentMember(request,env);
    await ensureGithubTables(env);
    const connection=await env.DB.prepare("SELECT encrypted_token FROM github_connections WHERE user_id=?").bind(userId).first();
    let revoked=false;
    if(connection){
      try{
        const token=await decryptGithubToken(connection.encrypted_token,env.GITHUB_TOKEN_ENCRYPTION_KEY);
        const auth=btoa(env.GITHUB_CLIENT_ID+":"+env.GITHUB_CLIENT_SECRET);
        const response=await fetch("https://api.github.com/applications/"+encodeURIComponent(env.GITHUB_CLIENT_ID)+"/grant",{
          method:"DELETE",
          headers:{accept:"application/vnd.github+json",authorization:"Basic "+auth,"x-github-api-version":"2022-11-28","user-agent":"DiamondChat-GitHub-Agent","content-type":"application/json"},
          body:JSON.stringify({access_token:token})
        });
        revoked=response.ok||response.status===404;
      }catch{}
    }
    await env.DB.batch([
      env.DB.prepare("DELETE FROM github_connections WHERE user_id=?").bind(userId),
      env.DB.prepare("DELETE FROM identity_links WHERE user_id=? AND provider='github'").bind(userId)
    ]);
    return json({ok:true,revoked});
  }catch(error){return githubErrorResponse(error)}
}
