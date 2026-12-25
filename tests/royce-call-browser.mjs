import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const fixture=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;--text:#f4f0e7;--gold:#d8b77e;--muted:#aaa;color:var(--text);background:#181510}dialog{box-sizing:border-box;width:calc(100vw - 16px);max-width:560px;padding:8px}form{display:flex}</style><dialog><p id="diamondPersonaStatus"></p><form id="diamondPersonaForm"><input aria-label="Message"></form></dialog>`;
const js=readFileSync(new URL('../diamond-royce-call.js',import.meta.url),'utf8'),css=readFileSync(new URL('../diamond-royce-call.css',import.meta.url),'utf8');
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{}),args:['--no-sandbox']});
try{
 for(const width of [320,390,820,1366]){
  const page=await browser.newPage({viewport:{width,height:760}});
  await page.setContent(fixture);await page.addStyleTag({content:css});await page.addScriptTag({content:js});
  await page.evaluate(()=>{
   window.premium=true;window.member='owner-sub';window.recognitions=[];window.utterances=[];window.sent=[];window.cancels=0;window.otherVoice=0;window.confirmCalls=0;
   class Recognition{constructor(){window.recognitions.push(this)}start(){this.started=true;this.onstart?.()}abort(){this.aborted=true;this.onend?.()}finish(text){this.onresult?.({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:true})]});this.onend?.()}}
   class Utterance{constructor(text){this.text=text}}
   Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:Recognition});Object.defineProperty(window,'webkitSpeechRecognition',{configurable:true,value:Recognition});Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speak(u){window.utterances.push(u);u.onstart?.()},cancel(){window.cancels++}}});Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:Utterance});
   window.confirm=()=>{window.confirmCalls++;throw Error('Unexpected secondary confirm')};const dialog=document.querySelector('dialog');dialog.showModal();
   window.call=DiamondRoyceCall.mount({dialog,isEligible:()=>window.premium,getMemberKey:()=>window.member,canStart:()=>true,sendTurn:async(text,{signal})=>{window.sent.push({text,aborted:signal.aborted});return 'A genuine fixture reply'},stopOtherVoice:()=>window.otherVoice++});
  });
  const callButton=page.getByRole('button',{name:'Call ROYES'});
  assert.equal(await page.evaluate(()=>window.recognitions.length),0);
  await page.locator('.diamond-royce-call-start').evaluate(b=>b.click());assert.equal(await page.evaluate(()=>window.recognitions.length),0);
  const disclosure=page.locator('.diamond-royce-call-disclosure');assert.equal(await disclosure.isVisible(),true);assert.match(await disclosure.textContent(),/private chat text.*does not record raw audio/);
  await page.getByText('Call privacy and limits',{exact:true}).click();assert.match(await page.locator('.diamond-royce-call-privacy').textContent(),/up to five hours/);
  await callButton.click();
  assert.equal(await page.locator('.diamond-royce-call').getAttribute('data-phase'),'listening');
  assert.equal(await page.evaluate(()=>window.confirmCalls===0&&window.otherVoice===1),true);
  await page.evaluate(()=>window.recognitions.at(-1).finish('Hello Royce'));
  await page.waitForFunction(()=>window.utterances.length===1);
  assert.equal(await page.evaluate(()=>window.sent[0].text),'Hello Royce');assert.equal(await page.locator('.diamond-royce-call').getAttribute('data-phase'),'speaking');
  await page.getByRole('button',{name:'Spoken reply playback'}).click();
  assert.equal(await page.getByRole('button',{name:'Spoken reply playback'}).getAttribute('aria-pressed'),'false');
  assert.equal(await page.evaluate(()=>window.cancels),1);
  await page.getByRole('button',{name:'Mute microphone'}).click();
  assert.equal(await page.evaluate(()=>window.recognitions.at(-1).aborted),true);
  assert.equal(await page.locator('.diamond-royce-call').getAttribute('data-phase'),'muted');
  await page.getByRole('button',{name:'Unmute microphone'}).click();
  assert.equal(await page.locator('.diamond-royce-call').getAttribute('data-phase'),'listening');
  assert.equal(await page.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth),true);
  await page.getByRole('button',{name:'Hang up'}).click();
  assert.equal(await page.evaluate(()=>window.recognitions.at(-1).aborted),true);assert.equal(await page.locator('.diamond-royce-call').getAttribute('data-phase'),'idle');
  const sentBefore=await page.evaluate(()=>window.sent.length);await callButton.click();
  await page.evaluate(()=>window.recognitions.at(-1).onerror({error:'not-allowed'}));assert.equal(await page.locator('.diamond-royce-call').getAttribute('data-phase'),'idle');assert.match(await page.locator('.diamond-royce-call-status').textContent(),/Microphone permission or access is unavailable/);assert.equal(await page.evaluate(()=>window.sent.length),sentBefore);
  assert.equal(await page.evaluate(()=>window.confirmCalls),0);
  await page.evaluate(()=>{window.premium=false;window.call.sync()});assert.equal(await page.locator('.diamond-royce-call').isVisible(),false);
  await page.close();console.log(`PASS ${width}px: visible actual modal call controls, synthetic speech/transport, mute, playback toggle, hangup, Premium revocation`);
 }
}finally{await browser.close()}
