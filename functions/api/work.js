import {getSession} from "./_auth.js";
import {getWorkCapabilities,resolveWorkPlan,inspectDiamondCloud} from "../_work-providers.js";
const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
async function member(request,env){return (await getSession(request,env))?.user_id||null;}
export async function onRequestGet({request,env}){
  if(!await member(request,env))return json({error:"Sign in to use the DIAMOND work tools."},401);
  return json({capabilities:getWorkCapabilities(),executionPolicy:"read-only-or-existing-reviewed-approval",operatorConnected:false});
}
export async function onRequestPost({request,env}){
  if(request.headers.get("Origin")!==new URL(request.url).origin)return json({error:"Request origin could not be verified."},403);
  if(!await member(request,env))return json({error:"Sign in to use the DIAMOND work tools."},401);
  if(Number(request.headers.get("content-length")||0)>8192)return json({error:"Work request too large."},413);
  let body;try{const raw=await request.text();if(raw.length>8192)return json({error:"Work request too large."},413);body=JSON.parse(raw);}catch{return json({error:"Invalid work request."},400);}
  let plan;try{plan=resolveWorkPlan(body);}catch(error){return json({error:error.message},400);}
  if(body.operation==="plan")return json({plan});
  if(body.operation!=="execute")return json({error:"Choose plan or execute."},400);
  if(plan.action!=="cloud.inspect")return json({error:"This work action is not connected or requires a durable review and approval. No action was executed.",plan},409);
  try{return json({plan,result:await inspectDiamondCloud()});}catch{return json({error:"DIAMOND Cloud public status is currently unavailable; no operation was executed."},503);}
}
