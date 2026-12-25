import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const html=read('index.html');const dialog=html.match(/<dialog id="diamondAssistantDialog"[\s\S]*?<\/dialog>/)?.[0];assert.ok(dialog);
const shell=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--panel:#191713;--bg:#161412;--text:#f4f0e7;--gold:#d8b77e;--muted:#aaa;--line:#d8b77e33}</style><button id="support">Support</button><button id="royce">Royce</button>${dialog}`;
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:760}});await page.setContent(shell);await page.addStyleTag({content:read('diamond-personal-assistants.css')});await page.addStyleTag({content:read('diamond-royce-call.css')});await page.addScriptTag({content:read('diamond-royce-call.js')});await page.addScriptTag({content:read('diamond-personal-assistants.js')});
 await page.evaluate(()=>{
  window.premium=true;window.member='verified-member';window.recognitions=[];window.utterances=[];window.sent=[];window.pending=[];window.stopped=0;
  class Recognition{constructor(){window.recognitions.push(this)}start(){this.onstart?.()}abort(){this.aborted=true;this.onend?.()}finish(text){this.onresult?.({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:true})]});this.onend?.()}}
  class Utterance{constructor(text){this.text=text}}
  Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:Recognition});Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speak(u){window.utterances.push(u);u.onstart?.()},cancel(){}}});Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:Utterance});
  window.confirm=()=>true;window.diamondWakeWorkspace={stop(){window.stopped++}};window.diamondComposerWorkspace={reset(){window.stopped++}};
  window.fetch=async(path,init)=>{
   if(path==='/api/assistant-persona?assistant=royce')return Response.json({assistant:'royce',messages:[]});
   if(path!=='/api/assistant-persona')throw Error('Unexpected route'); const body=JSON.parse(init.body);window.sent.push({path,body});
   if(body.message==='Hold this request')return new Promise((resolve,reject)=>{window.pending.push({resolve,signal:init.signal});init.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true})});
   return Response.json({assistant:body.assistant,answer:'Private reply',messages:[{role:'user',content:body.message},{role:'assistant',content:'Private reply'}]});
  };
  window.panel=DiamondPersonaPanel.mount({dialog:document.getElementById('diamondAssistantDialog'),supportButton:document.getElementById('support'),royceButton:document.getElementById('royce'),isPremium:()=>window.premium,getMemberKey:()=>window.member});
 });
 await page.locator('#royce').click(); const callButton=page.getByRole('button',{name:'Call Royce'});await callButton.waitFor();await callButton.click();
 assert.equal(await page.locator('#diamondPersonaInput').isDisabled(),true);assert.equal(await page.evaluate(()=>window.stopped),2);
 await page.evaluate(()=>window.recognitions.at(-1).finish('Hello privately'));
 await page.waitForFunction(()=>window.utterances.length===1);
 const sent=await page.evaluate(()=>window.sent);assert.deepEqual(sent,[{path:'/api/assistant-persona',body:{assistant:'royce',message:'Hello privately',delivery:'voice'}}]);
 assert.match(await page.locator('#diamondPersonaTranscript').innerText(),/Hello privately[\s\S]+Private reply/);
 await page.getByRole("button",{name:"Interrupt"}).click();assert.equal(await page.evaluate(()=>window.recognitions.length),2);await page.evaluate(()=>window.recognitions.at(-1).finish('Hold this request'));
 await page.waitForFunction(()=>window.pending.length===1);await page.getByRole('button',{name:'Hang up'}).click();await page.waitForFunction(()=>!document.getElementById('diamondPersonaInput').disabled);
 assert.equal(await page.evaluate(()=>window.pending[0].signal.aborted),true);
 await page.locator('#diamondPersonaInput').fill('Manual fallback');await page.locator('#diamondPersonaSend').click();await page.waitForFunction(()=>window.sent.length===3);
 assert.equal(await page.evaluate(()=>window.sent[2].body.message),'Manual fallback');assert.equal(await page.evaluate(()=>window.utterances.length),1);
 await callButton.click();await page.evaluate(()=>{window.member='other';window.panel.sync()});assert.equal(await page.locator('#diamondAssistantDialog').isVisible(),false);assert.equal(await page.evaluate(()=>window.recognitions.at(-1).aborted),true);
 await page.locator('#support').click();assert.equal(await page.locator('.diamond-royce-call').isVisible(),false);await page.locator('#diamondPersonaClose').click();
 await page.evaluate(()=>{window.premium=false;window.panel.sync()});assert.equal(await page.locator('#royce').isVisible(),false);await page.close();
 console.log('PASS actual personal-assistant modal: same Premium API, spoken reply, auto-send, in-flight hangup abortion, typed fallback, member change, guest/support gating.');
}finally{await browser.close()}
