/* Canonical Diamond browser voice intent contract, deterministic and non-executing.
   Only explicitly initiated final recognition can produce a command. The host owns permission and navigation. */
(function(root){
"use strict";
const VERSION=1;
const reasons=Object.freeze({
 inactive:"No explicitly activated final voice command.",
 empty:"No speech was recognized.",
 lengthy:"Voice command is too long. Try a shorter command.",
 unsafe:"That address is not a supported HTTPS website domain. Type the address if needed.",
 multiple:"Say one browser command at a time.",
 incomplete:"Say what you want to search for or open.",
 playback:"Say what to search for on YouTube. Diamond does not automatically play media."
});
const freeze=value=>Object.freeze(value),blocked=key=>freeze({kind:"blocked",reason:reasons[key]});
const knownNames=Object.freeze({"youtube":"https://www.youtube.com/","you tube":"https://www.youtube.com/","google":"https://www.google.com/","wikipedia":"https://www.wikipedia.org/","diamondchat":"https://diamondchat.pages.dev/","diamond chat":"https://diamondchat.pages.dev/","diamondsite":"https://diamondsite.pages.dev/","diamond site":"https://diamondsite.pages.dev/","diamond lounge":"https://diamond-lounge.pages.dev/","diamondlounge":"https://diamond-lounge.pages.dev/"});
const trustedHosts=new Set([...Object.values(knownNames).map(url=>url.slice(8,-1)),"youtube.com","google.com","wikipedia.org","diamondlounge.pages.dev","diamondbot.pages.dev","diamondcloud.pages.dev","diamondofficial.pages.dev","diamondlux.pages.dev"]);
const clean=value=>typeof value==="string"?value.trim().replace(/\s+/g," "):"";
const validText=(value,max=300)=>typeof value==="string"&&value.length>0&&value.length<=max&&value===clean(value)&&!/[\u0000-\u001f\u007f]/.test(value);
function domain(value){
 if(typeof value!=="string"||value.length>253||/[^a-zA-Z0-9.-]/.test(value))return null;
 const host=value.toLowerCase().replace(/\.$/,"");
 if(!/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)||/(?:^|\.)xn--/.test(host)||/\.(?:local|localhost|internal|test|invalid|onion|example|home|lan)$/.test(host))return null;
 return host;
}
function address(value){
 if(!validText(value,260)||/\s/.test(value)||/[\u0000-\u001f\u007f@\\?#%]/.test(value))return null;
 const match=value.match(/^(?:https:\/\/)?([A-Za-z0-9.-]+)\/?$/i);
 const host=match&&domain(match[1]);return host?"https://"+host+"/":null;
}
function navigation(url){const host=url.slice(8,-1);return freeze({kind:"navigate",url,label:"Open "+host,requiresConfirmation:!trustedHosts.has(host)})}
function search(query,website=false){return freeze({kind:"search",query,label:(website?"Find website: ":"Search: ")+query,requiresConfirmation:website})}
function youtube(query){return freeze({kind:"youtube-search",query,url:"https://www.youtube.com/results?search_query="+encodeURIComponent(query),label:"Find on YouTube: "+query,requiresConfirmation:false})}
function parse(text,{activated=false,final=false}={}){
 if(activated!==true||final!==true)return blocked("inactive");
 if(typeof text!=="string"||!text.trim())return blocked("empty");
 if(text.length>300)return blocked("lengthy");
 if(/[\u0000-\u001f\u007f]/.test(text))return blocked("multiple");
 const value=clean(text).replace(/^(?:please\s+)/i,"");
 // One explicit command only. Never turn embedded or quoted instructions into navigation.
 if(/(?:\b(?:and then|then|also|and)\s+(?:please\s+)?(?:search|open|play)\b|[;&|]\s*(?:please\s+)?(?:search|open|play)\b)/i.test(value))return blocked("multiple");
 if(/^(?:search(?:\s+for)?|open)[.!?]?$/i.test(value))return blocked("incomplete");
 let m=value.match(/^search(?:\s+for)?\s+(.+)$/i);
 if(m)return validText(clean(m[1]),240)?search(clean(m[1])):blocked("lengthy");
 m=value.match(/^play\s+(.+?)\s+on\s+you\s*tube[.!?]?$/i);
 if(m)return validText(clean(m[1]),240)?youtube(clean(m[1])):blocked("lengthy");
 if(/^play(?:\s|$)/i.test(value))return blocked("playback");
 m=value.match(/^open\s+(.+)$/i);
 if(m){
  const target=clean(m[1]).replace(/[.!?]$/,"");
  const named=knownNames[target.toLowerCase()];if(typeof named==="string")return navigation(named);
  const url=address(target);if(url)return navigation(url);
  // Anything looking like a URL but failing exact public-domain grammar is denied, not guessed.
  if(!target||/(?:[:\[\]]|\/\/|[@\\?#%]|\b[a-z0-9-]+\.[a-z0-9-]+\b|^\d+(?:\.\d+)+$|^localhost$)/i.test(target)||target.includes("/"))return blocked("unsafe");
  if(validText(target,160))return search(target,true);
  return blocked("lengthy");
 }
 if(/^(?:search(?:\s+for)?|open)[.!?]?$/i.test(value))return blocked("incomplete");
 return freeze({kind:"dictation",text:clean(text)});
}
function validate(intent){
 if(!intent||typeof intent!=="object"||Array.isArray(intent))return false;
 const keys=(...allowed)=>Object.keys(intent).every(k=>allowed.includes(k))&&Object.keys(intent).length===allowed.length;
 switch(intent.kind){
  case "search":
   return keys("kind","query","label","requiresConfirmation")&&validText(intent.query,240)&&typeof intent.requiresConfirmation==="boolean"&&intent.label===(intent.requiresConfirmation?"Find website: ":"Search: ")+intent.query;
  case "navigate":
   return keys("kind","url","label","requiresConfirmation")&&typeof intent.url==="string"&&address(intent.url)===intent.url&&intent.requiresConfirmation===!trustedHosts.has(intent.url.slice(8,-1))&&intent.label==="Open "+intent.url.slice(8,-1);
  case "youtube-search":
   return keys("kind","query","url","label","requiresConfirmation")&&validText(intent.query,240)&&intent.requiresConfirmation===false&&intent.url==="https://www.youtube.com/results?search_query="+encodeURIComponent(intent.query)&&intent.label==="Find on YouTube: "+intent.query;
  case "dictation":return keys("kind","text")&&validText(intent.text);
  case "blocked":return keys("kind","reason")&&Object.values(reasons).includes(intent.reason);
  default:return false;
 }
}
root.DiamondBrowserIntents=Object.freeze({version:VERSION,parse,validate});
})(globalThis);
