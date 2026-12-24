import {validRepository,validBranch,validFilePath,githubConfigured} from "../github/_shared.js";
import {hashSecret} from "../_auth.js";
import {readPremiumMembership} from "../_premium.js";
import {prepareGithubProposal} from "../github/proposals.js";

export const json=(value,status=200)=>Response.json(value,{status,headers:{"cache-control":"no-store"}});
const QUERY_FIELDS="id,repo,branch,goal,paths_json,status,attempts,proposal_id,test_status,test_summary,commit_sha,commit_url,error,created_at,updated_at";
const ACTIVE_STATES="'queued','running','review','committing'";
export const validId=value=>typeof value==="string"&&/^[0-9a-f-]{36}$/i.test(value);
export function normalizeTask(input){
  const repo=String(input?.repo||"").trim(),branch=String(input?.branch||"").trim(),goal=String(input?.goal||"").trim();
  const paths=Array.isArray(input?.paths)?[...new Set(input.paths.filter(path=>typeof path==="string").map(path=>path.trim()).filter(Boolean))]:[];
  if(!validRepository(repo)||!validBranch(branch)||goal.length<8||goal.length>2400||!paths.length||paths.length>8||paths.some(path=>!validFilePath(path)))
    return null;
  return {repo,branch,goal,paths};
}
export function publicTask(row){
  return {...row,paths:JSON.parse(row.paths_json||"[]"),paths_json:undefined};
}
export async function listTasks(env,userId){
  const rows=await env.DB.prepare("SELECT "+QUERY_FIELDS+" FROM royes_tasks WHERE user_id=? ORDER BY created_at DESC LIMIT 25").bind(userId).all();
  return (rows.results||[]).map(publicTask);
}
export async function getTask(env,userId,id){
  return env.DB.prepare("SELECT "+QUERY_FIELDS+" FROM royes_tasks WHERE id=? AND user_id=?").bind(id,userId).first();
}
export async function queueTask(env,userId,task){
  if(!githubConfigured(env))return {error:"GitHub coding is not configured for this deployment.",status:503};
  // Only a member's own connected account may execute the selected target later.
  const connection=await env.DB.prepare("SELECT user_id FROM github_connections WHERE user_id=?").bind(userId).first();
  if(!connection)return {error:"Connect GitHub from account settings first.",status:403};
  const id=crypto.randomUUID(),now=new Date().toISOString();
  const inserted=await env.DB.prepare(
    "INSERT INTO royes_tasks (id,user_id,repo,branch,goal,paths_json,status,created_at,updated_at) SELECT ?,?,?,?,?,?,'queued',?,? WHERE (SELECT COUNT(*) FROM royes_tasks WHERE user_id=? AND status IN ("+ACTIVE_STATES+"))<10 RETURNING id"
  ).bind(id,userId,task.repo,task.branch,task.goal,JSON.stringify(task.paths),now,now,userId).first();
  return inserted?{id,status:201}:{status:429,error:"Review or cancel your existing tasks before queuing more."};
}
export async function verifyWorker(request,env){
  const bearer=request.headers.get("authorization")||"";
  const actual=bearer.startsWith("Bearer ")?bearer.slice(7):"";
  const expected=env.ROYES_WORKER_SECRET||"";
  if(!/^[A-Za-z0-9_-]{32,256}$/.test(actual)||!/^[A-Za-z0-9_-]{32,256}$/.test(expected))return false;
  const enc=new TextEncoder();
  const a=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(actual)));
  const b=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(expected)));
  let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  return diff===0;
}
export async function claimTask(env){
  const now=new Date().toISOString(),expires=new Date(Date.now()+5*60*1000).toISOString(),lease=crypto.randomUUID();
  // An expired claim may be retried, bounded by 3 attempts. Only the winning lease can publish status.
  // Terminal cleanup only touches one indexed job per tick to avoid repeated broad scans.
  await env.DB.prepare("UPDATE royes_tasks SET status='failed',error='Worker lease expired after three attempts.',updated_at=?,lease_token=NULL,lease_expires_at=NULL WHERE id=(SELECT id FROM royes_tasks WHERE status='running' AND attempts>=3 AND lease_expires_at<=? ORDER BY created_at LIMIT 1)").bind(now,now).run();
  return env.DB.prepare("UPDATE royes_tasks SET status='running',attempts=attempts+1,lease_token=?,lease_expires_at=?,updated_at=?,error=NULL WHERE id=(SELECT id FROM royes_tasks WHERE (status='queued' OR (status='running' AND lease_expires_at<=?)) AND attempts<3 ORDER BY created_at LIMIT 1) RETURNING id,user_id,repo,branch,goal,paths_json,lease_token").bind(lease,expires,now,now).first();
}
// A trusted sandbox verifies the exact generated proposal; no GitHub token or arbitrary shell command is passed.
export function proposalDigest(proposal){
  return hashSecret(JSON.stringify({proposalId:proposal.proposalId,repo:proposal.repo,branch:proposal.branch,baseSha:proposal.baseSha,
    commitMessage:proposal.commitMessage,files:proposal.files}));
}
async function verifyProposal(env,row,proposal){
  const digest=await proposalDigest(proposal);
  if(typeof env.ROYES_VERIFY?.fetch!=="function")return {testStatus:"unavailable",testDigest:null,testSummary:"No trusted project test runner is configured."};
  try{
    const response=await env.ROYES_VERIFY.fetch("https://royes-verify-internal/v1/verify",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({taskId:row.id,memberId:row.user_id,proposalDigest:digest,repo:proposal.repo,
        branch:proposal.branch,baseSha:proposal.baseSha,files:proposal.files,scope:"repository-preset-tests"})
    });
    if(!response.ok)throw Error("Test runner did not respond successfully.");
    const result=await response.json();
    if(result.taskId!==row.id||result.proposalDigest!==digest||result.baseSha!==proposal.baseSha
      ||!["passed","failed"].includes(result.status)||typeof result.summary!=="string"||!result.summary.trim())throw Error("Invalid test evidence.");
    return {testStatus:result.status,testDigest:result.status==="passed"?digest:null,testSummary:result.summary.slice(0,500)};
  }catch{return {testStatus:"unavailable",testDigest:null,testSummary:"The trusted test runner did not return valid evidence."}}
}
export async function runOneTask(env,origin){
  const row=await claimTask(env);
  if(!row)return {status:"idle"};
  let result;
  try{
    const membership=await readPremiumMembership(env,{user_id:row.user_id},Date.now(),origin);
    if(membership.plan!=="premium"||!membership.codingWorker)throw new Error("Premium membership or the private coding engine is unavailable.");
    const task=normalizeTask({repo:row.repo,branch:row.branch,goal:row.goal,paths:JSON.parse(row.paths_json)});
    if(!task)throw new Error("Saved task scope is invalid.");
    const response=await prepareGithubProposal(env,row.user_id,task,{task:true});
    const proposal=await response.json();
    if(!response.ok||!validId(proposal.proposalId))throw new Error(String(proposal.error||"A proposal could not be prepared.").slice(0,300));
    result={status:"review",proposalId:proposal.proposalId,error:null,...await verifyProposal(env,row,proposal)};
  }catch(error){result={status:"failed",proposalId:null,error:String(error?.message||"Task failed.").slice(0,300),testStatus:"unavailable",testDigest:null,testSummary:null}}
  const updated=await env.DB.prepare("UPDATE royes_tasks SET status=?,proposal_id=?,error=?,test_status=?,test_digest=?,test_summary=?,lease_token=NULL,lease_expires_at=NULL,updated_at=? WHERE id=? AND status='running' AND lease_token=? RETURNING id")
    .bind(result.status,result.proposalId,result.error,result.testStatus,result.testDigest,result.testSummary,new Date().toISOString(),row.id,row.lease_token).first();
  return {status:updated?result.status:"lease_lost",taskId:row.id};
}
