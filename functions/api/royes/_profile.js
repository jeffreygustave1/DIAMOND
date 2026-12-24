const choices=Object.freeze({hat:["none","cowboy","fedora","cap"],glasses:["none","aviator","round","square"],earrings:["none","stud","hoop","gold"]});
export const defaultProfile=Object.freeze({hat:"none",glasses:"aviator",earrings:"stud",voicePreference:"default"});
export function avatarPatch(value){
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  let result={};for(const key of Object.keys(value)){if(!Object.hasOwn(choices,key)||!choices[key].includes(value[key]))return null;result[key]=value[key]}
  return Object.keys(result).length?result:null;
}
export function parseAvatarCommand(value){
  if(typeof value!=="string"||value.length>150)return null;
  const command=value.trim().toLowerCase().replace(/^(?:hey\s+)?royes[,:]?\s+/,"").replace(/^please\s+/,"").replace(/[.!?]$/,"").trim();
  for(const [key,values] of Object.entries(choices)){
    const plural=key==="hat"?"hat":key;
    if(new RegExp("^(?:remove|take off) (?:your |the )?"+plural+"$").test(command))return {[key]:"none"};
    const options=values.filter(x=>x!=="none").join("|");
    let match=command.match(new RegExp("^(?:wear|put on|use) (?:a |the )?("+options+") "+plural+"$"))||
      command.match(new RegExp("^(?:change|switch|set) (?:your |the )?"+plural+" to ("+options+"|none)$"));
    if(match)return {[key]:match[1]};
  }
  return null;
}
export async function getProfile(env,userId){
  const row=await env.DB.prepare("SELECT hat,glasses,earrings,voice_preference FROM royes_profiles WHERE user_id=?").bind(userId).first();
  return row?{hat:row.hat,glasses:row.glasses,earrings:row.earrings,voicePreference:row.voice_preference}:{...defaultProfile};
}
export async function saveProfile(env,userId,patch,voicePreference){
  const current=await getProfile(env,userId),next={...current,...patch,...(voicePreference?{voicePreference}:{})};
  await env.DB.prepare("INSERT INTO royes_profiles(user_id,hat,glasses,earrings,voice_preference,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET hat=excluded.hat,glasses=excluded.glasses,earrings=excluded.earrings,voice_preference=excluded.voice_preference,updated_at=excluded.updated_at")
    .bind(userId,next.hat,next.glasses,next.earrings,next.voicePreference,new Date().toISOString()).run();
  return next;
}
export async function voiceProfileStatus(env,userId){
  if(typeof env.ROYES_REALTIME?.fetch!=="function")return {personalAvailable:false,defaultAvailable:false,enrollmentAvailable:false};
  try{
    const response=await env.ROYES_REALTIME.fetch("https://royes-realtime-internal/v1/profile",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"status",memberId:userId,defaultProfileId:env.ROYES_DEFAULT_VOICE_PROFILE_ID||null})});
    if(!response.ok)throw Error("Voice profile status unavailable");
    const state=await response.json();
    return {personalAvailable:state.personalAvailable===true&&state.personalConsentVerified===true,defaultAvailable:state.defaultAvailable===true&&state.founderConsentVerified===true,enrollmentAvailable:state.enrollmentAvailable===true&&/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(env.ROYES_VOICE_ENROLL_ORIGIN||"")};
  }catch{return {personalAvailable:false,defaultAvailable:false,enrollmentAvailable:false}}
}
