// Run on an explicitly authorized, always-on host. No GitHub tokens leave the server.
const origin=new URL(process.env.ROYES_WORKER_ORIGIN||"");
if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)throw Error("ROYES_WORKER_ORIGIN must be the HTTPS DiamondChat origin.");
const secret=process.env.ROYES_WORKER_SECRET||"";
if(!/^[A-Za-z0-9_-]{32,256}$/.test(secret))throw Error("A high-entropy ROYES_WORKER_SECRET is required.");
const pollMs=Number(process.env.ROYES_POLL_MS||60000);
if(!Number.isInteger(pollMs)||pollMs<30000||pollMs>300000)throw Error("ROYES_POLL_MS must be 30000–300000.");
let stopping=false;for(const signal of ["SIGINT","SIGTERM"])process.on(signal,()=>stopping=true);
while(!stopping){
  try{
    const response=await fetch(new URL("/api/royes/worker",origin),{method:"POST",headers:{authorization:"Bearer "+secret},redirect:"error",signal:AbortSignal.timeout(240000)});
    const result=await response.json();
    if(!response.ok)throw Error("Worker returned HTTP "+response.status);
    if(result.status!=="idle")console.log(JSON.stringify({status:result.status,taskId:result.taskId}));
  }catch(error){console.error(String(error.message||"Worker request failed.").slice(0,160))}
  if(!stopping)await new Promise(resolve=>setTimeout(resolve,pollMs));
}
