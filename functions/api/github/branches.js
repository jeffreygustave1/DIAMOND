import {getGithubConnection,githubFetch,githubErrorResponse,validRepository} from "./_shared.js";

export async function onRequestGet({request,env}){
  try{
    const repo=new URL(request.url).searchParams.get("repo")||"";
    if(!validRepository(repo))return Response.json({error:"Choose a valid owner/repository."},{status:400});
    const {token}=await getGithubConnection(request,env);
    const branches=await githubFetch(token,"/repos/"+repo+"/branches?per_page=100");
    return Response.json({branches:(Array.isArray(branches)?branches:[]).map(branch=>branch.name)},{headers:{"cache-control":"no-store"}});
  }catch(error){return githubErrorResponse(error)}
}
