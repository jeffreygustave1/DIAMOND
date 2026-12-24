const choices=Object.freeze({hat:["none","cowboy","fedora","cap"],glasses:["none","aviator","round","square"],earrings:["none","stud","hoop","gold"]});
export const defaultProfile=Object.freeze({character:"royce",hat:"none",glasses:"aviator",earrings:"stud",voicePreference:"default",assistantName:"ROYCE",pronouns:"he/him",overlayX:.92,overlayY:.82,overlayMinimized:false});
export const characters=Object.freeze(["royce","royes"]);
export const isCharacter=value=>characters.includes(value);
export const characterDefaults=character=>character==="royes"?{...defaultProfile,character:"royes",assistantName:"ROYES",pronouns:"she/her"}:{...defaultProfile};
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
function profileRow(row,character){
  return row?{character,hat:row.hat,glasses:row.glasses,earrings:row.earrings,voicePreference:row.voice_preference,
    assistantName:row.assistant_name,pronouns:row.pronouns,overlayX:row.overlay_x,overlayY:row.overlay_y,overlayMinimized:row.overlay_minimized===1}:characterDefaults(character);
}
export async function getSelectedCharacter(env,userId){
  const row=await env.DB.prepare("SELECT character FROM royes_character_selection WHERE user_id=?").bind(userId).first();
  if(row&&!isCharacter(row.character))throw Error("Stored assistant selection is invalid.");
  return row?.character||"royce";
}
export async function getProfile(env,userId,selected){
  const character=selected??await getSelectedCharacter(env,userId);
  if(!isCharacter(character))throw Error("Invalid assistant character.");
  return profileRow(await env.DB.prepare("SELECT "+profileFields+" FROM royes_character_profiles WHERE user_id=? AND character=?").bind(userId,character).first(),character);
}
export async function selectCharacter(env,userId,character){
  if(!isCharacter(character))throw Error("Invalid assistant character.");
  await env.DB.prepare("INSERT INTO royes_character_selection(user_id,character,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET character=excluded.character,updated_at=excluded.updated_at").bind(userId,character,new Date().toISOString()).run();
  return getProfile(env,userId,character);
}
export async function saveProfile(env,userId,patch,voicePreference,selected){
  const character=selected??await getSelectedCharacter(env,userId);
  if(!isCharacter(character))throw Error("Invalid assistant character.");
  // Target a fixed, authenticated member + allowlisted character; a late write never changes the other profile.
  const values={...(patch||{}),...(voicePreference?{voicePreference}:{})};
  const defaults=characterDefaults(character);
  const keys=["hat","glasses","earrings","voicePreference","assistantName","pronouns","overlayX","overlayY","overlayMinimized"];
  const convert=(key,value)=>key==="overlayMinimized"?Number(value):value;
  const initial=keys.map(key=>convert(key,values[key]??defaults[key]));
  const updates=keys.map(key=>Object.hasOwn(values,key)?convert(key,values[key]):null);
  const sql="INSERT INTO royes_character_profiles(user_id,character,"+profileFields+",updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,character) DO UPDATE SET hat=COALESCE(?,hat),glasses=COALESCE(?,glasses),earrings=COALESCE(?,earrings),voice_preference=COALESCE(?,voice_preference),assistant_name=COALESCE(?,assistant_name),pronouns=COALESCE(?,pronouns),overlay_x=COALESCE(?,overlay_x),overlay_y=COALESCE(?,overlay_y),overlay_minimized=COALESCE(?,overlay_minimized),updated_at=excluded.updated_at RETURNING "+profileFields;
  const row=await env.DB.prepare(sql).bind(userId,character,...initial,new Date().toISOString(),...updates).first();
  if(!row)throw Error("Assistant profile could not be saved.");
  return profileRow(row,character);
}
export const defaultVoiceProfileId=(env,character)=>character==="royes"?env.ROYES_FEMALE_DEFAULT_VOICE_PROFILE_ID||null:env.ROYES_DEFAULT_VOICE_PROFILE_ID||null;
export async function voiceProfileStatus(env,userId,character="royce"){
  if(typeof env.ROYES_REALTIME?.fetch!=="function")return {personalAvailable:false,defaultAvailable:false,enrollmentAvailable:false};
  try{
    const response=await env.ROYES_REALTIME.fetch("https://royes-realtime-internal/v1/profile",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"status",memberId:userId,character,defaultProfileId:defaultVoiceProfileId(env,character)})});
    if(!response.ok)throw Error("Voice profile status unavailable");
    const state=await response.json();
    return {personalAvailable:state.personalAvailable===true&&state.personalConsentVerified===true,defaultAvailable:state.defaultAvailable===true&&state.founderConsentVerified===true&&(character!=="royes"||!!defaultVoiceProfileId(env,character)),enrollmentAvailable:state.enrollmentAvailable===true&&/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(env.ROYES_VOICE_ENROLL_ORIGIN||"")};
  }catch{return {personalAvailable:false,defaultAvailable:false,enrollmentAvailable:false}}
}
