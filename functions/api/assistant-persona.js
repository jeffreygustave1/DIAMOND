import {getSession} from "./_auth.js";
import {json,sameOrigin,rateLimit} from "./auth/_shared.js";
import {askSharedAssistant} from "../_shared-assistant.js";

const ROYCE_CONTEXT="Your public-facing name is ROYES, DiamondChat's Premium personal AI assistant, using she/her pronouns, powered by the shared DIAMOND Core (not a separate underlying model). Be warm, sophisticated and practical. Help the member plan, organize, write, think through decisions and solve problems. Maintain continuity from this private Royce conversation. When useful offer a concise plan or next action. You have no scheduled/background action, email, device access, ticket or external account tools in this panel. Do not imply you have performed any such action. Never ask for passwords or verification codes. Do not claim you remember beyond supplied history.";
const ROYCE_VOICE_CONTEXT="This turn is part of a live, foreground voice conversation. Respond as natural speech with the result or acknowledgment first, normally one to three short sentences. Use everyday spoken phrasing, no markdown bullets, decorative symbols, or stage directions. Preserve earlier names, plans, corrections and requests and answer brief follow-ups in that context. If the member asks for detailed steps, answer in short spoken chunks and offer to continue. Never claim actual phone, speaker hardware, background listening or external actions.";
const MAX_MESSAGE=4000,MAX_ANSWER=8000,MAX_SAVED=20;
const normalize=(value,limit=MAX_SAVED)=>Array.isArray(value)?value.filter(x=>x&&["user","assistant"].includes(x.role)&&typeof x.content==="string").slice(-limit).map(x=>({role:x.role,content:x.content.slice(0,x.role==="user"?MAX_MESSAGE:MAX_ANSWER)})):[];
async function verifiedRoyceSubject(env,session){
  if(!session?.user_id)return null;
  const row=await env.DB.prepare("SELECT l.sub FROM diamond_identity_links l JOIN diamond_owner_premium_grants g ON g.sub=l.sub JOIN users u ON u.id=l.user_id WHERE l.user_id=?").bind(session.user_id).first();
  return typeof row?.sub==="string"&&row.sub?row.sub:null;
}
async function readThread(env,sub){
  const row=await env.DB.prepare("SELECT revision,turns_json FROM diamond_royce_threads WHERE sub=?").bind(sub).first();
  return row?{revision:row.revision,messages:normalize(JSON.parse(row.turns_json))}:{revision:0,messages:[]};
}
export async function onRequestGet({request,env}){
  if(new URL(request.url).searchParams.get("assistant")!=="royce")return json({error:"Unknown assistant."},400);
  try{
    const session=await getSession(request,env,{strict:true});
    const sub=await verifiedRoyceSubject(env,session);
    if(!sub)return json({error:"ROYES requires a verified Premium account."},403);
    const thread=await readThread(env,sub);
    return json({assistant:"royce",messages:thread.messages});
  }catch{return json({error:"ROYES’s private conversation is temporarily unavailable."},503);}
}
export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  try{
    if(Number(request.headers.get("content-length")||0)>64000)return json({error:"The request is too large."},413);
    const raw=await request.text();
    if(raw.length>64000)return json({error:"The request is too large."},413);
    let body;try{body=JSON.parse(raw)}catch{return json({error:"Invalid request."},400)}
    const assistant=body?.assistant;
    if(assistant==="support")return json({error:"Diamond Support is available only on an authorized installed website. Manage your website setup in DiamondChat."},403);
    if(assistant!=="royce")return json({error:"Unknown assistant."},400);
    const message=typeof body.message==="string"?body.message.trim():"";
    if(!message||message.length>MAX_MESSAGE)return json({error:"Enter a message of up to 4,000 characters."},400);
    const session=await getSession(request,env,{strict:true});
    if(!session?.owner_id)return json({error:"Refresh DiamondChat to start a secure workspace."},401);
    const sub=assistant==="royce"?await verifiedRoyceSubject(env,session):null;
    if(assistant==="royce"&&!sub)return json({error:"ROYES requires a verified Premium account."},403);
    if(typeof env.ASSISTANT?.fetch!=="function")return json({error:"The assistant engine is temporarily unavailable."},503);
    const voiceTurn=assistant==="royce"&&body.delivery==="voice";
    // Typed/support requests retain their existing rate limit. Every Royce turn
    // additionally shares one verified-account budget across clients and IPs;
    // selecting voice mode cannot create another allowance for the same member.
    if(!voiceTurn&&!await rateLimit(request,env,session.user_id||"guest","diamond-persona-"+assistant))return json({error:"Please wait a few minutes before sending more assistant messages."},429);
    if(sub&&!await rateLimit(request,env,sub,"diamond-royce-combined",20,true))return json({error:"Please wait before sending more ROYES messages."},429);
    const thread=sub?await readThread(env,sub):{messages:normalize(body.history,6)};
    const history=thread.messages.slice(-6);
    const shared=await askSharedAssistant(env,{
      message,history,mode:voiceTurn?"fast":"think",systemContext:voiceTurn?ROYCE_CONTEXT+" "+ROYCE_VOICE_CONTEXT:ROYCE_CONTEXT
    });
    if(!shared.ok)return json({error:"The assistant engine is temporarily unavailable. Please try again."},shared.status===429?429:503);
    const result=await shared.json();
    const answer=typeof result.answer==="string"?result.answer.trim().slice(0,MAX_ANSWER):"";
    if(!answer)return json({error:"The assistant returned no response. Please try again."},502);
    const messages=normalize([...thread.messages,{role:"user",content:message},{role:"assistant",content:answer}]);
    if(sub){
      // One private thread per authenticated subject. Recheck the active session
      // and grant atomically, and reject simultaneous stale writes from another device.
      const saved=await env.DB.prepare(`INSERT INTO diamond_royce_threads(sub,revision,turns_json,updated_at)
        SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM diamond_identity_links l JOIN diamond_owner_premium_grants g ON g.sub=l.sub JOIN guest_sessions s ON s.user_id=l.user_id
        WHERE l.sub=? AND l.user_id=? AND s.token_hash=? AND s.expires_at>?)
        ON CONFLICT(sub) DO UPDATE SET revision=excluded.revision,turns_json=excluded.turns_json,updated_at=excluded.updated_at
        WHERE diamond_royce_threads.revision=?`).bind(sub,thread.revision+1,JSON.stringify(messages),new Date().toISOString(),sub,session.user_id,session.token_hash,new Date().toISOString(),thread.revision).run();
      if(saved.meta?.changes!==1)return json({error:"Your ROYES conversation changed on another device or your session ended. Reopen ROYES to continue."},409);
    }
    return json({assistant,answer,messages});
  }catch{return json({error:"The assistant is temporarily unavailable. Please try again."},503);}
}
