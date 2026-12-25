// Shared conversation context policy. Only explicit messages already supplied
// for this conversation are eligible; there is no cross-conversation lookup.
export const MAX_HISTORY_ITEMS=8;
export const MAX_HISTORY_CANDIDATES=24;
export const MAX_HISTORY_CHARS=24000;
const clean=value=>typeof value==="string"?value.trim():"";
export function clipHistoryTurn(value,limit=6000){
 limit=Math.max(0,Math.floor(Number(limit)||0));const content=clean(value);if(!limit)return "";if(content.length<=limit)return content;
 const marker="\n\n[Middle of earlier message omitted to fit conversation context.]\n\n";
 const available=limit-marker.length;if(available<=0)return content.slice(-limit);
 const head=Math.floor(available*.6),tail=available-head;
 return content.slice(0,head)+marker+content.slice(-tail);
}
export function normalizeHistoryCandidates(value,message=""){
 const supplied=Array.isArray(value)?value.slice(-MAX_HISTORY_CANDIDATES):[];
 const candidates=supplied.filter(item=>item&&["user","assistant"].includes(item.role)&&typeof item.content==="string");
 if(candidates.at(-1)?.role==="user"&&clean(candidates.at(-1).content)===clean(message))candidates.pop();
 return candidates.map(item=>({role:item.role,content:clipHistoryTurn(item.content)})).filter(item=>item.content);
}
const ignored=new Set(["this","that","with","from","please","what","when","where","which","have","want","need","could","would","should","make","help","there","their","then","just","your","about","good","very","will","also","more","some","into","like","does","they","them","thing","things","work","working"]);
function terms(value){const all=[...new Set((value.toLowerCase().match(/[a-z][a-z0-9_.-]{3,}/g)||[]).filter(t=>!ignored.has(t)))];return new Set(all.length<=128?all:[...all.slice(0,64),...all.slice(-64)]);}
const constraint=/\b(?:must|must not|never|only|do not|don't|keep|preserve|require|instead|correction|replace|no paid|without|using|use|needs to|command bar|serverscriptservice|starterplayerscripts|modulescript|localscript)\b/i;
export function selectConversationHistory(value,message=""){
 const history=normalizeHistoryCandidates(value,message),n=history.length;
 if(!n)return [];
 const recentStart=Math.max(0,n-4),recent=history.slice(recentStart);
 const query=terms(clean(message));
 const reference=terms(recent.filter(x=>x.role==="user").map(x=>x.content).join(" "));
 const hasOlder=recentStart>0,selected=[];
 let used=0;
 // Keep the most recent exchange contiguous; reserve a bounded portion for
 // older instructions when there are older turns, not another model call.
 const recentBudget=hasOlder?18000:MAX_HISTORY_CHARS;
 for(let i=n-1;i>=recentStart;i--){const content=clipHistoryTurn(history[i].content,Math.min(6000,Math.floor((recentBudget-used)/(i-recentStart+1))));if(content){selected.push({index:i,role:history[i].role,content});used+=content.length;}}
 const ranked=history.slice(0,recentStart).map((item,index)=>{
  const words=[...terms(item.content)],queryOverlap=words.filter(x=>query.has(x)).length,overlap=words.filter(x=>reference.has(x)).length;
  const score=Math.min(queryOverlap,6)*6+Math.min(overlap,6)*2+(item.role==="user"?8:0)+(item.role==="user"&&constraint.test(item.content)?(queryOverlap||overlap?18:4):0)+index/Math.max(1,recentStart);
  return {item,index,score};
 }).sort((a,b)=>b.score-a.score||b.index-a.index);
 for(const {item,index} of ranked){if(selected.length>=MAX_HISTORY_ITEMS||used>=MAX_HISTORY_CHARS)break;const content=clipHistoryTurn(item.content,Math.min(6000,MAX_HISTORY_CHARS-used));if(content){selected.push({index,role:item.role,content});used+=content.length;}}
 return selected.sort((a,b)=>a.index-b.index).map(({role,content})=>({role,content}));
}
export function codingIntent(message,history=[]){
 const current=clean(message),prior=[...history].reverse().filter(x=>x.role==="user").slice(0,8).map(x=>x.content);
 const roblox=/\b(?:roblox|luau|suncoast county rp|roblox studio|serverScriptService|starterPlayerScripts)\b/i;
 const codeRequest=/\b(?:code|coding|script|localscript|modulescript|command bar|function|debug|bug|syntax|implementation|program|full replacement|paste[- ]ready|paste into|run this)\b/i;
 const failure=/\b(?:doesn['’]?t work|didn['’]?t work|not working|nothing (?:happened|appeared|showed)|no (?:house|result|output)|full replacement|complete replacement|fix it|try again)\b/i;
 const generate=/\b(?:write|generate|build|make|create|fix|replace|implement|debug|complete|give me|produce)\b/i;
 const lang=/\b(?:python|javascript|typescript|java|rust|golang|c\+\+|html|css|powershell|bash|sql|lua|luau|react|node\.js)\b/i;
 const currentRoblox=roblox.test(current),priorRoblox=prior.find(x=>roblox.test(x)||(/\bcommand bar\b/i.test(x)&&codeRequest.test(x)));
 const inherited=!!priorRoblox&&(failure.test(current)||codeRequest.test(current));
 const isRoblox=(currentRoblox||inherited)&&(codeRequest.test(current)||generate.test(current)||failure.test(current));
 const general=!isRoblox&&(codeRequest.test(current)&&(generate.test(current)||lang.test(current)||/\b(?:error|not working)\b/i.test(current))||generate.test(current)&&lang.test(current));
 if(!isRoblox&&!general)return null;
 const choose=value=>{
  // Explicit conversion/placement target takes priority over source type.
  if(/\b(?:convert|move|put|place|use|create|write)\b[^.\n]{0,60}\b(?:LocalScript|StarterPlayerScripts|StarterGui)\b/i.test(value))return "client";
  if(/\b(?:convert|move|put|place|use|create|write)\b[^.\n]{0,60}\bModuleScript\b/i.test(value))return "module";
  if(/\b(?:convert|move|put|place|use|create|write)\b[^.\n]{0,60}\b(?:ServerScriptService|server script)\b/i.test(value))return "server";
  if(/\bcommand\s*bar\b/i.test(value))return "command-bar";
  if(/\b(?:LocalScript|StarterPlayerScripts|StarterGui)\b/i.test(value))return "client";
  if(/\bModuleScript\b/i.test(value))return "module";
  if(/\b(?:ServerScriptService|server script)\b/i.test(value))return "server";
  return "";
 };
 const placement=isRoblox?(choose(current)||prior.map(choose).find(Boolean)||"unspecified"):"general";
 const full=/\b(?:complete|full|entire|replacement|paste[- ]ready|all (?:of )?the code|single script|everything)\b/i.test(current)||failure.test(current);
 return {kind:isRoblox?"roblox":"general",placement,full};
}
export function concreteCodingIntent(coding,message){
 return Boolean(coding&&(coding.kind==="roblox"||coding.full||/\b(?:python|javascript|typescript|java|rust|golang|c\+\+|html|css|powershell|bash|sql|lua|luau|react|node\.js)\b/i.test(message)||/\x60{3,}/.test(message)));
}
// Automatic careful routing uses the existing expanded coding allowance: both
// Auto and Think already use the same 1900/2600 token cap and 17s deadline.
// Other requests, explicit modes and voice are unchanged.
export function premiumAutoCareful(message,history=[]){
 const selected=selectConversationHistory(history,message),coding=codingIntent(message,selected);
 return Boolean(concreteCodingIntent(coding,message)&&(coding.full||/\b(?:fix|debug|refactor|implement|step.by.step|multi.step)\b/i.test(message)));
}
