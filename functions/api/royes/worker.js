import {verifyWorker,runOneTask,json} from "./_tasks.js";
export async function onRequestPost({request,env}){
  if(!await verifyWorker(request,env))return json({error:"Worker authentication failed."},401);
  try{
    if(!env.DB)return json({error:"Task storage is unavailable."},503);
    return json(await runOneTask(env,new URL(request.url).origin));
  }catch{return json({error:"The worker could not claim or update a task."},503)}
}
