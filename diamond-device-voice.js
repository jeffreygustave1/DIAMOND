/* Honest temporary device-voice fallback. Never claims to be DIAMOND's neural voice. */
(function(root){
"use strict";
const knownFemale=/^(?:microsoft\s+)?(?:samantha|ava|allison|zira|aria|jenny|victoria|susan|serena|karen|moira)(?:\b|$)/i;
function pickFemaleVoice(synthesis,lang="en-US"){
 let voices=[];try{voices=synthesis?.getVoices?.()||[]}catch{}
 const language=String(lang||"en-US").toLowerCase().split("-")[0];
 const known=voices.filter(v=>v&&String(v.lang||"").toLowerCase().split("-")[0]===language&&(knownFemale.test(String(v.name||""))||/\bfemale\b/i.test(String(v.name||""))));
 return known.find(v=>String(v.lang||"").toLowerCase()===String(lang).toLowerCase())||known[0]||null;
}
function apply(utterance,synthesis,lang){
 if(!utterance)return false;
 const voice=pickFemaleVoice(synthesis,lang);
 if(voice)try{utterance.voice=voice;utterance.lang=voice.lang;return true}catch{}
 return false;
}
root.DiamondDeviceVoice=Object.freeze({pickFemaleVoice,apply,label:"Temporary device voice · DIAMOND neural voice not connected"});
})(globalThis);
