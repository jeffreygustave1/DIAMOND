import {getGithubConnection,githubFetch,githubErrorResponse} from "./_shared.js";

export async function onRequestGet({request,env}){
  try{
    const {token}=await getGithubConnection(request,env);
    const repos=await githubFetch(token,"/user/repos?affiliation=owner%2Ccollaborator%2Corganization_member&sort=updated&per_page=100");
    return Response.json({repositories:(Array.isArray(repos)?repos:[]).filter(repo=>!repo.archived&&!repo.disabled).map(repo=>({
      fullName:repo.full_name,
      defaultBranch:repo.default_branch,
      private:!!repo.private,
      push:!!repo.permissions?.push
    }))},{headers:{"cache-control":"no-store"}});
  }catch(error){return githubErrorResponse(error)}
}
