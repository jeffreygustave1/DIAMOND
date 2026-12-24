const choices=Object.freeze({hat:["none","cowboy","fedora","cap"],glasses:["none","aviator","round","square"],earrings:["none","stud","hoop","gold"]});
export const defaultProfile=Object.freeze({hat:"none",glasses:"aviator",earrings:"stud",voicePreference:"default",assistantName:"ROYCE",pronouns:"he/him",overlayX:.92,overlayY:.82,overlayMinimized:false});
export function avatarPatch(value){
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  let result={};for(const key of Object.keys(value)){if(!Object.hasOwn(choices,key)||!choices[key].includes(value[key]))return null;result[key]=value[key]}
  return Object.keys(result).length?result:null;
}
export function preferencesPatch(value){
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const result={};for(const [key,item] of Object.entries(value)){
    if(key==="assistantName"){const name=typeof item==="string"?item.trim():"";if(!/^\p{L}[\p{L}\p{N} .\x27’-]{0,31}$/u.test(name))return null;result[key]=name;}
    else if(key==="pronouns"){if(!["she/her","he/him","they/them"].includes(item))return null;result[key]=item;}
    else if(key==="overlayX"||key==="overlayY"){if(typeof item!=="number"||!Number.isFinite(item)||item<0||item>1)return null;result[key]=item;}
    else if(key==="overlayMinimized"){if(typeof item!=="boolean")return null;result[key]=item;}
    else return null;
  }
  return Object.keys(result).length?result:null;
}
export function parseAvatarCommand(value){
  if(typeof value!=="string"||value.length>150)return null;
  const command=value.trim().toLowerCase().replace(/^(?:hey\s+)?(?:royce|royes)[,:]?\s+/,"").replace(/^please\s+/,"").replace(/[.!?]$/,"").trim();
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
const profileFields="hat,glasses,earrings,voice_preference,assistant_name,pronouns,overlay_x,overlay_y,overlay_minimized";
function profileRow(row){
  return row?{hat:row.hat,glasses:row.glasses,earrings:row.earrings,voicePreference:row.voice_preference,
    assistantName:row.assistant_name,pronouns:row.pronouns,overlayX:row.overlay_x,overlayY:row.overlay_y,overlayMinimized:row.overlay_minimized===1}:{...defaultProfile};
}
export async function getProfile(env,userId){
  return profileRow(await env.DB.prepare("SELECT "+profileFields+" FROM royes_profiles WHERE user_id=?").bind(userId).first());
}
export async function saveProfile(env,userId,patch,voicePreference){
  // Atomic field-level merge prevents an overlay-position update from overwriting another customization.
  const values={...(patch||{}),...(voicePreference?{voicePreference}:{})};
  const keys=["hat","glasses","earrings","voicePreference","assistantName","pronouns","overlayX","overlayY","overlayMinimized"];
  const convert=(key,value)=>key==="overlayMinimized"?Number(value):value;
  const initial=keys.map(key=>convert(key,values[key]??defaultProfile[key]));
  const updates=keys.map(key=>Object.hasOwn(values,key)?convert(key,values[key]):null);
  const sql="INSERT INTO royes_profiles(user_id,"+profileFields+",updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET hat=COALESCE(?,hat),glasses=COALESCE(?,glasses),earrings=COALESCE(?,earrings),voice_preference=COALESCE(?,voice_preference),assistant_name=COALESCE(?,assistant_name),pronouns=COALESCE(?,pronouns),overlay_x=COALESCE(?,overlay_x),overlay_y=COALESCE(?,overlay_y),overlay_minimized=COALESCE(?,overlay_minimized),updated_at=excluded.updated_at RETURNING "+profileFields;
  const row=await env.DB.prepare(sql).bind(userId,...initial,new Date().toISOString(),...updates).first();
  if(!row)throw Error("ROYCE profile could not be saved.");
  return profileRow(row);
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
