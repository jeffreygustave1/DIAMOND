const PUBLIC_ORIGIN = "https://diamondcloud.pages.dev";
const CLOUD_INTERNAL_ORIGIN = "https://diamondcloud-internal";
const CAPABILITIES = Object.freeze([
  {id:"cloud.inspect",provider:"diamondcloud",label:"Inspect DIAMOND Cloud health and platform capabilities",kind:"read-only",status:"configured-public"},
  {id:"cloud.projects",provider:"diamondcloud",label:"List authorized projects",kind:"read-only",status:"operator-connection-required"},
  {id:"cloud.builds",provider:"diamondcloud",label:"Inspect authorized project builds",kind:"read-only",status:"operator-connection-required"},
  {id:"cloud.queue-build",provider:"diamondcloud",label:"Prepare a build request",kind:"review-required",status:"operator-connection-and-durable-approval-required"},
  {id:"github.propose",provider:"github",label:"Prepare repository changes",kind:"review-required",status:"existing-account-panel"},
  {id:"github.commit",provider:"github",label:"Commit a reviewed proposal",kind:"approval-required",status:"existing-account-panel"}
]);
const clean=(v,n=180)=>typeof v==="string"?v.trim().slice(0,n):"";
const validProject=v=>typeof v==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(v)&&v!=="."&&v!=="..";
const validRef=v=>typeof v==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,127}$/.test(v)&&!v.includes("..")&&!v.includes("//");
export function getWorkCapabilities(){return CAPABILITIES.map(x=>({...x}));}
export function resolveWorkPlan(input){
  const id=clean(input?.action,80),cap=CAPABILITIES.find(x=>x.id===id);
  if(!cap)throw new Error("Select a registered work action.");
  let scope={};
  if(["cloud.builds","cloud.queue-build"].includes(id)){
    if(!validProject(input.projectId))throw new Error("Choose a valid, authorized project identifier.");
    scope.projectId=input.projectId;
  }
  if(id==="cloud.queue-build"){
    if(input.sourceRef!=null&&!validRef(input.sourceRef))throw new Error("Choose a valid source reference.");
    if(input.sourceRevision!=null&&!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(input.sourceRevision))throw new Error("Choose an exact source commit digest.");
    scope.sourceRef=input.sourceRef||null;scope.sourceRevision=input.sourceRevision||null;
  }
  return {action:id,provider:cap.provider,kind:cap.kind,scope,status:"planned",execution:id==="cloud.inspect"?"available-read-only":"not-connected-or-review-required",approvalRequired:cap.kind!=="read-only", durableExecution:false,notice:id==="cloud.queue-build"?"A build plan does not start a job. Verify owner, exact revision, tests, and durable approval first.":id.startsWith("github.")?"Use the existing connected account panel to choose a repository, review the proposal, and explicitly approve a commit.":"Read-only operation; no production change."};
}
async function boundedJSON(response){
  if(!response.ok)throw Error("Provider returned "+response.status+".");
  if(Number(response.headers.get("content-length")||0)>128000)throw Error("Provider response too large.");
  // Bound streamed bytes, not only the advertised content length.
  const reader=response.body?.getReader();if(!reader)throw Error("Provider response missing.");
  let total=0,chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>128000){await reader.cancel();throw Error("Provider response too large.");}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(total);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}return JSON.parse(new TextDecoder().decode(bytes));
}
export async function inspectDiamondCloud(fetcher=globalThis.fetch.bind(globalThis)){
  const get=path=>fetcher(PUBLIC_ORIGIN+path,{method:"GET",redirect:"error",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(7000)}).then(boundedJSON);
  const [health,platform]=await Promise.all([get("/api/health"),get("/api/platform")]);
  // Only intentionally public fields are returned. No raw provider response or identity data.
  return {provider:"diamondcloud",execution:"read-only-completed",observedAt:new Date().toISOString(),health:{status:clean(health.status)||clean(health.service)||"unreported",reachable:true,phase:clean(health.phase)||null,writeOperationsEnabled:health.write_operations_enabled===true,productionMigrationsEnabled:health.production_migrations_enabled===true},platform:{product:clean(platform.product),status:clean(platform.status),capabilities:(Array.isArray(platform.capabilities)?platform.capabilities:[]).slice(0,30).map(x=>({id:clean(x?.id,80),name:clean(x?.name),status:clean(x?.status,220)})),safety:{productionWriteOperations:platform.safety?.productionWriteOperations===true,dnsCutoverEnabled:platform.safety?.dnsCutoverEnabled===true,automaticProviderDeletion:platform.safety?.automaticProviderDeletion===true}},notice:"These are public foundation service facts, not evidence that a private project, build worker or runtime is connected."};
}
// Future trusted server connection only. Browser cannot select endpoint, token or member identity.
// A per-member credential resolver must validate the provider token subject/audience; never use a shared admin token.
export function createCloudOperatorAdapter({binding,resolveMemberCredential}={}){
  async function read(member,path){
    if(!member?.user_id||typeof binding?.fetch!=="function"||typeof resolveMemberCredential!=="function")throw Error("Verified member-scoped DIAMOND Cloud operator connection required.");
    const credential=await resolveMemberCredential(member.user_id);
    if(!credential||credential.owner!==member.user_id||credential.verified!==true||typeof credential.token!=="string"||credential.token.length>8192||!credential.token||/[\r\n]/.test(credential.token))throw Error("Provider identity could not be verified.");
    const response=await binding.fetch(CLOUD_INTERNAL_ORIGIN+path,{method:"GET",headers:{Authorization:"Bearer "+credential.token,Accept:"application/json"},redirect:"error"});
    return boundedJSON(response);
  }
  return {listProjects:member=>read(member,"/v1/projects?limit=50&offset=0"),listBuilds:(member,id)=>{if(!validProject(id))throw Error("Choose a valid project identifier.");return read(member,"/v1/projects/"+encodeURIComponent(id)+"/builds");}};
}

export function isCloudInspectionRequest(input){
  const message=clean(input,520);
  if(!message||message.length>500||!/(?:\bdiamond\s*cloud\b)/i.test(message))return false;
  if(/\b(?:delete|deploy|migrate|purchase|buy|commit|push|create|edit|restart|queue)\b/i.test(message))return false;
  return /\b(?:check|inspect|verify|status|health|ready|readiness|independent|independence|running|capabilities|available|operational)\b/i.test(message);
}
export function formatCloudInspection(result){
  if(result?.execution!=="read-only-completed")return "I could not verify DIAMOND Cloud's current public status. No provider action was executed.";
  const health=result.health,platform=result.platform;
  return "I checked DIAMOND Cloud's public health and platform endpoints just now.\n\n"+
    "Health: "+(health.status||"unreported")+". Phase: "+(health.phase||"unreported")+".\n"+
    "Platform: "+(platform.status||"unreported")+". Production writes: "+(platform.safety.productionWriteOperations?"reported enabled":"disabled")+
    ". DNS cutover: "+(platform.safety.dnsCutoverEnabled?"reported enabled":"disabled")+".\n\n"+
    "This is a public read-only check, not proof of an independently hosted operator, a deployed build worker, a successful build or a production migration.\n"+
    "Sources: https://diamondcloud.pages.dev/api/health and https://diamondcloud.pages.dev/api/platform";
}
