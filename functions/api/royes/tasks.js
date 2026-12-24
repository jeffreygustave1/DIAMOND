import {getSession} from "../_auth.js";
import {readPremiumMembership,premiumAccessError} from "../_premium.js";
import {sameOrigin} from "../auth/_shared.js";
import {onRequestPost as approvedCommit} from "../github/commit.js";
import {json,validId,normalizeTask,listTasks,getTask,queueTask,publicTask,proposalDigest} from "./_tasks.js";

async function access(request,env){
  const session=await getSession(request,env),membership=await readPremiumMembership(env,session,Date.now(),new URL(request.url).origin);
  if(membership.plan!=="premium"){
    const failure=premiumAccessError(membership);
    return {error:json({error:failure.error,code:failure.code},failure.status)};
  }
  return {session,membership};
}
export async function onRequestGet({request,env}){
  const auth=await access(request,env);
  if(auth.error)return auth.error;
  const userId=auth.session.user_id,id=new URL(request.url).searchParams.get("id");
  try{
    if(!id)return json({tasks:await listTasks(env,userId),workerConfigured:auth.membership.codingWorker});
    if(!validId(id))return json({error:"Invalid task ID."},400);
    const row=await getTask(env,userId,id);
    if(!row)return json({error:"Task not found."},404);
    let proposal=null;
    if(row.status==="review"&&validId(row.proposal_id)){
      const saved=await env.DB.prepare("SELECT id,repo,branch,base_sha,summary,commit_message,files_json,expires_at FROM github_commit_proposals WHERE id=? AND user_id=?").bind(row.proposal_id,userId).first();
      if(saved&&Date.parse(saved.expires_at)>Date.now())
        proposal={proposalId:saved.id,repo:saved.repo,branch:saved.branch,baseSha:saved.base_sha,summary:saved.summary,commitMessage:saved.commit_message,expiresAt:saved.expires_at,files:JSON.parse(saved.files_json)};
    }
    return json({task:publicTask(row),proposal});
  }catch{return json({error:"ROYCE task storage is not available."},503)}
}
export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  const auth=await access(request,env);if(auth.error)return auth.error;
  const userId=auth.session.user_id;
  try{
    const body=await request.json(),action=body.action||"queue";
    if(action==="queue"){
      if(!auth.membership.codingWorker)return json({error:"A durable ROYCE coding worker is not configured yet."},503);
      const task=normalizeTask(body);if(!task)return json({error:"Choose a repository and branch, describe the change, and specify 1–8 safe file paths."},400);
      const result=await queueTask(env,userId,task);
      return json(result.error?{error:result.error}:{id:result.id,status:"queued"},result.status);
    }
    const id=body.id;if(!validId(id))return json({error:"Invalid task ID."},400);
    const row=await getTask(env,userId,id);if(!row)return json({error:"Task not found."},404);
    if(action==="cancel"){
      const result=await env.DB.prepare("UPDATE royes_tasks SET status='cancelled',lease_token=NULL,lease_expires_at=NULL,updated_at=? WHERE id=? AND user_id=? AND status IN ('queued','running','review') RETURNING id").bind(new Date().toISOString(),id,userId).first();
      return result?json({status:"cancelled"}):json({error:"The task is no longer cancellable."},409);
    }
    if(action!=="approve"||body.approved!==true||row.status!=="review"||body.proposalId!==row.proposal_id)
      return json({error:"Review the saved proposal and explicitly approve it before committing."},409);
    if(row.test_status!=="passed")return json({error:"A trusted project test runner must pass the exact proposal before committing."},409);
    const verified=await env.DB.prepare("SELECT test_digest FROM royes_tasks WHERE id=? AND user_id=? AND status='review' AND test_status='passed'").bind(id,userId).first();
    const saved=await env.DB.prepare("SELECT id,repo,branch,base_sha,commit_message,files_json,expires_at FROM github_commit_proposals WHERE id=? AND user_id=?").bind(row.proposal_id,userId).first();
    if(!saved||Date.parse(saved.expires_at)<=Date.now())return json({error:"The verified proposal expired. Queue and review a new proposal."},410);
    const digest=await proposalDigest({proposalId:saved.id,repo:saved.repo,branch:saved.branch,baseSha:saved.base_sha,commitMessage:saved.commit_message,files:JSON.parse(saved.files_json)});
    if(!verified?.test_digest||verified.test_digest!==digest)return json({error:"The proposal changed after its tests. A new verification is required."},409);
    const claimed=await env.DB.prepare("UPDATE royes_tasks SET status='committing',updated_at=? WHERE id=? AND user_id=? AND status='review' AND proposal_id=? AND test_status='passed' AND test_digest=? RETURNING id").bind(new Date().toISOString(),id,userId,row.proposal_id,digest).first();
    if(!claimed)return json({error:"This task is already being processed."},409);
    // Reuse the existing approval-gated, base-SHA-checked non-force-push commit handler.
    // The approval is explicit and scoped to this exact reviewed proposal.
    const result=await approvedCommit({request:new Request(new URL("/api/github/commit",request.url),{method:"POST",headers:request.headers,body:JSON.stringify({proposalId:row.proposal_id})}),env,data:{royesTaskId:id}});
    const value=await result.json();
    await env.DB.prepare("UPDATE royes_tasks SET status=?,commit_sha=?,commit_url=?,error=?,updated_at=? WHERE id=? AND user_id=? AND status='committing'")
      .bind(result.ok?"committed":"failed",result.ok?value.commitSha:null,result.ok?value.commitUrl:null,result.ok?null:String(value.error||"Commit failed; verify the branch before retrying.").slice(0,300),new Date().toISOString(),id,userId).run();
    return json(result.ok?{status:"committed",commitUrl:value.commitUrl,commitSha:value.commitSha}:value,result.status);
  }catch{return json({error:"ROYCE could not finish that operation. If committing, check GitHub before retrying."},503)}
}
