import {getSession} from "./_auth.js";
const MODEL="@cf/openai/whisper-large-v3-turbo",RATE=16000,MAX=44+RATE*2*30;
const json=(o,status=200)=>Response.json(o,{status,headers:{"cache-control":"no-store"}});
const enabled=env=>env.DIAMOND_AUDIO_NOTES_ENABLED==="true"&&!!env.AI&&!!env.DB;
export function validWav(bytes){
 if(bytes.length<44+RATE*2||bytes.length>MAX||(bytes.length-44)%2)return false;
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const tag=(i,s)=>Array.from(s).every((c,j)=>bytes[i+j]===c.charCodeAt(0));
 return tag(0,"RIFF")&&d.getUint32(4,true)===bytes.length-8&&tag(8,"WAVE")&&tag(12,"fmt ")&&d.getUint32(16,true)===16&&d.getUint16(20,true)===1&&d.getUint16(22,true)===1&&d.getUint32(24,true)===RATE&&d.getUint32(28,true)===RATE*2&&d.getUint16(32,true)===2&&d.getUint16(34,true)===16&&tag(36,"data")&&d.getUint32(40,true)===bytes.length-44;
}
async function readLimited(request){
 if(Number(request.headers.get("content-length"))>MAX||!request.body)return null;
 const reader=request.body.getReader(),chunks=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>MAX){await reader.cancel();return null}chunks.push(value)}const bytes=new Uint8Array(n);let offset=0;for(const v of chunks){bytes.set(v,offset);offset+=v.length}return bytes;}finally{reader.releaseLock()}
}
export async function onRequestGet({request,env}){
 if(!enabled(env))return json({available:false});
 const session=await getSession(request,env);return json({available:!!session?.user_id});
}
export async function onRequestPost({request,env}){
 if(!enabled(env))return json({error:"Audio transcription is not enabled."},503);
 if(request.headers.get("origin")!==new URL(request.url).origin||request.headers.get("x-diamond-audio-consent")!=="reviewed"||request.headers.get("content-type")!=="audio/wav")return json({error:"Explicit same-origin audio submission required."},403);
 const session=await getSession(request,env);if(!session?.user_id)return json({error:"Member sign-in required."},401);
 let bytes;try{bytes=await readLimited(request)}catch{return json({error:"Recording cannot be read."},400)}
 if(!bytes||!validWav(bytes))return json({error:"Use a valid 1–30-second mono PCM recording."},400);
 // Charge reservations BEFORE inference, fail closed for missing DB table or daily allowance.
 const day=new Date().toISOString().slice(0,10);
 try{
  const member=await env.DB.prepare("INSERT INTO audio_note_budget (day,scope,requests) VALUES (?,?,1) ON CONFLICT(day,scope) DO UPDATE SET requests=requests+1 WHERE requests<5 RETURNING requests").bind(day,"member:"+session.user_id).first();
  if(!member)return json({error:"Daily voice-note allowance reached."},429);
  const global=await env.DB.prepare("INSERT INTO audio_note_budget (day,scope,requests) VALUES (?,?,1) ON CONFLICT(day,scope) DO UPDATE SET requests=requests+1 WHERE requests<40 RETURNING requests").bind(day,"global").first();
  if(!global)return json({error:"Daily shared voice-note allowance reached."},429);
 }catch{return json({error:"Voice-note allowance service unavailable."},503)}
 try{
  let encoded="";for(let i=0;i<bytes.length;i+=8192)encoded+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const result=await env.AI.run(MODEL,{audio:btoa(encoded),task:"transcribe",vad_filter:true});
  const transcript=typeof result?.text==="string"?result.text.trim().slice(0,4000):"";
  return transcript?json({transcript}):json({error:"No speech recognized. Record again or type."},422);
 }catch{return json({error:"Transcription unavailable. Try again later or type."},503)}
}
