// Private adapter contract for eventual authenticated media provider service.
// Not exposed as a route. A host must verify membership and action approval
// server-side before passing a principal/approval to this module.
const TYPES=Object.freeze({
  "image.generate":{input:false,mime:["image/png","image/jpeg","image/webp"]},
  "image.edit":{input:true,mime:["image/png","image/jpeg","image/webp"]},
  "image.background.remove":{input:true,mime:["image/png","image/webp"]},
  "image.gif.animate":{input:true,mime:["image/gif"]},
  "video.generate":{input:false,mime:["video/mp4","video/webm"]}
});
const validId=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{12,128}$/.test(x);
const denied=(code)=>({status:"unavailable",code,completed:false});
export function mediaCapabilities({provider,approvedActions=[]}={}){
  return Object.keys(TYPES).map(action=>({action,available:!!provider?.fetch&&approvedActions.includes(action),requiresVerifiedMember:true,requiresExplicitApproval:true,output:"scoped-artifact"}));
}
export async function executeMediaAction({provider,approvedActions=[],principal,approval,request,artifactStore}={}){
  const action=request?.action;const policy=Object.hasOwn(TYPES,action)?TYPES[action]:null;
  if(!policy)return denied("UNKNOWN_ACTION");
  if(!principal?.verifiedMember||!validId(principal.memberId))return denied("MEMBER_REQUIRED");
  if(!provider?.fetch||!approvedActions.includes(action))return denied("PROVIDER_UNCONFIGURED");
  if(!artifactStore?.owns)return denied("ARTIFACT_STORAGE_UNCONFIGURED");
  const prompt=typeof request.prompt==="string"?request.prompt.trim():"";
  const inputId=request.inputId||null;
  if(prompt.length>3000||(!prompt&&action!=="image.background.remove")||
     (policy.input?!validId(inputId):inputId!==null)||!validId(request.operationId))return denied("INVALID_REQUEST");
  // Approval is created by the server-side task ledger; never a browser flag.
  // Its scope must match the entire action intent, not just an action name.
  if(!approval?.verified||approval.owner!==principal.memberId||approval.operationId!==request.operationId||
     approval.action!==action||approval.prompt!==prompt||approval.inputId!==inputId||
     !Number.isSafeInteger(approval.expiresAt)||approval.expiresAt<Date.now())return denied("APPROVAL_REQUIRED");
  if(inputId&&!await artifactStore.owns(principal.memberId,inputId))return denied("ARTIFACT_NOT_FOUND");
  let result;
  try{
    const r=await provider.fetch(new Request("https://media.internal/v1/action",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action,owner:principal.memberId,prompt,inputId,operationId:request.operationId})}));
    if(!r.ok)return denied("PROVIDER_ERROR");
    result=await r.json();
  }catch{return denied("PROVIDER_ERROR");}
  // A queued task is NOT a finished image/video. Never let an untrusted URL
  // or HTML payload become a rendered artifact.
  if(result.status==="queued"&&validId(result.jobId))return {status:"queued",jobId:result.jobId,completed:false};
  const artifact=result.artifact;
  if(result.status!=="completed"||!validId(artifact?.id)||!policy.mime.includes(artifact.mime)||
     artifact.owner!==principal.memberId||!await artifactStore.owns(principal.memberId,artifact.id))return denied("INVALID_PROVIDER_RESULT");
  return {status:"completed",completed:true,artifact:{id:artifact.id,mime:artifact.mime}};
}
