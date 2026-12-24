import {sameOrigin} from "../auth/_shared.js";
import {currentMember,githubErrorResponse,githubFetch,getGithubConnection,validBranch,validFilePath,validRepository} from "./_shared.js";

function json(data,status=200){
  return Response.json(data,{status,headers:{"cache-control":"no-store"}});
}

export async function onRequestPost({request,env,data}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  try{
    const {userId}=await currentMember(request,env);
    const body=await request.json(),proposalId=String(body.proposalId||"");
    if(!/^[0-9a-f-]{36}$/i.test(proposalId))return json({error:"Review a valid GitHub proposal before committing."},400);
    // A ROYES draft can be committed only through its specific durable task approval.
    // Missing new table is allowed for legacy non-ROYES workspaces before migration.
    let royesTask=null;
    try{royesTask=await env.DB.prepare("SELECT id,status FROM royes_tasks WHERE proposal_id=? AND user_id=?").bind(proposalId,userId).first()}
    catch(error){if(!/no such table.*royes_tasks/i.test(String(error?.message||error)))throw error;}
    if(royesTask&&(royesTask.status!=="committing"||data?.royesTaskId!==royesTask.id))return json({error:"Approve this proposal from its ROYES task after reviewing the full changes."},409);
    const {token}=await getGithubConnection(request,env);
    const proposal=await env.DB.prepare("SELECT repo,branch,base_sha,base_tree_sha,commit_message,files_json,expires_at FROM github_commit_proposals WHERE id=? AND user_id=?").bind(proposalId,userId).first();
    if(!proposal)return json({error:"This change proposal was not found. Draft it again."},404);
    if(Date.parse(proposal.expires_at)<=Date.now()){
      await env.DB.prepare("DELETE FROM github_commit_proposals WHERE id=? AND user_id=?").bind(proposalId,userId).run();
      return json({error:"This proposal expired. Review a fresh proposal before committing."},410);
    }
    if(!validRepository(proposal.repo)||!validBranch(proposal.branch))return json({error:"The saved proposal has an invalid target."},400);
    const branchPath=proposal.branch.split("/").map(encodeURIComponent).join("/");
    const ref=await githubFetch(token,"/repos/"+proposal.repo+"/git/ref/heads/"+branchPath);
    if(ref.object?.sha!==proposal.base_sha)return json({error:"The target branch changed after this proposal was drafted. Refresh the branch and review a new proposal."},409);
    let files;
    try{files=JSON.parse(proposal.files_json)}catch{return json({error:"The saved proposal is invalid. Draft it again."},500)}
    if(!Array.isArray(files)||!files.length||files.length>8)return json({error:"The saved proposal has an invalid file list."},400);
    const tree=[];
    for(const file of files){
      const path=String(file?.path||"");
      if(!validFilePath(path))return json({error:"The proposal contains an unsafe file path."},400);
      if(file.action==="delete"){
        tree.push({path,mode:"100644",type:"blob",sha:null});
      }else if((file.action==="create"||file.action==="update")&&typeof file.content==="string"&&file.content.length<=120000){
        const blob=await githubFetch(token,"/repos/"+proposal.repo+"/git/blobs",{method:"POST",body:{content:file.content,encoding:"utf-8"}});
        tree.push({path,mode:"100644",type:"blob",sha:blob.sha});
      }else return json({error:"The proposal contains an invalid file change."},400);
    }
    const newTree=await githubFetch(token,"/repos/"+proposal.repo+"/git/trees",{method:"POST",body:{base_tree:proposal.base_tree_sha,tree}});
    const commit=await githubFetch(token,"/repos/"+proposal.repo+"/git/commits",{method:"POST",body:{message:proposal.commit_message,tree:newTree.sha,parents:[proposal.base_sha]}});
    const updated=await fetch("https://api.github.com/repos/"+proposal.repo+"/git/refs/heads/"+branchPath,{
      method:"PATCH",
      headers:{accept:"application/vnd.github+json",authorization:"Bearer "+token,"x-github-api-version":"2022-11-28","user-agent":"DiamondChat-GitHub-Agent","content-type":"application/json"},
      body:JSON.stringify({sha:commit.sha,force:false})
    });
    let result={};
    try{result=await updated.json()}catch{}
    if(!updated.ok){
      if(updated.status===409||updated.status===422)return json({error:"GitHub rejected the update because the branch changed. No branch was force-pushed; draft and review against the latest version."},409);
      return json({error:String(result.message||"GitHub could not update the branch.").slice(0,240)},updated.status);
    }
    await env.DB.prepare("DELETE FROM github_commit_proposals WHERE id=? AND user_id=?").bind(proposalId,userId).run();
    return json({ok:true,repo:proposal.repo,branch:proposal.branch,commitSha:commit.sha,commitUrl:commit.html_url});
  }catch(error){return githubErrorResponse(error)}
}
