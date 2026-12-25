import test from 'node:test';
import assert from 'node:assert/strict';
import '../diamond-device-voice.js';
const {pickFemaleVoice,apply}=globalThis.DiamondDeviceVoice;
test('temporary female device fallback uses only recognized female names in the correct language',()=>{
 const male={name:'Microsoft David',lang:'en-US'},zira={name:'Microsoft Zira - English (United States)',lang:'en-US'},femaleUK={name:'Google UK English Female',lang:'en-GB'},unknown={name:'Default',lang:'en-US'};
 const synth={getVoices:()=>[male,femaleUK,unknown,zira]};
 assert.equal(pickFemaleVoice(synth,'en-US'),zira);assert.equal(pickFemaleVoice(synth,'en-GB'),femaleUK);
 assert.equal(pickFemaleVoice(synth,'fr-FR'),null);assert.equal(pickFemaleVoice({getVoices:()=>[male,unknown]},'en-US'),null);
 const utterance={lang:'en-US'};assert.equal(apply(utterance,synth,'en-US'),true);assert.equal(utterance.voice,zira);
 assert.equal(apply({},null,'en-US'),false);
});
