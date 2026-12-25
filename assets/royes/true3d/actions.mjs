export function parseVirtualActivity(text){
 const v=String(text??"").toLowerCase().trim().replace(/^(?:royce|royes)[,:\s]+/,"").replace(/[.!?]+$/,"").replace(/^please\s+/,"").replace(/^can you\s+/,"");
 const actions={"cook noodles":"noodles","make noodles":"noodles","cook carrot":"carrot","cook carrots":"carrot","boil eggs":"eggs","boil egg":"eggs","do artwork":"art","draw artwork":"art","draw a picture":"art","draw":"art","stop":"cancel","cancel":"cancel","stop cooking":"cancel","stop drawing":"cancel"};
 return actions[v]||null;
}
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
export const phaseOf=(action,elapsed)=>{
 if(!["noodles","carrot","eggs","art"].includes(action))return {phase:"idle",progress:0};
 let span=action==="art"?9:12;let t=clamp(elapsed/span,0,1);
 if(t>=1)return {phase:"complete",progress:1};
 if(t<.2)return {phase:"prepare",progress:t};
 if(t<.85)return {phase:action==="art"?"draw":"stir",progress:t};
 return {phase:"finish",progress:t};
};
