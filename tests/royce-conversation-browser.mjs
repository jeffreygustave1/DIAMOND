import {chromium} from 'playwright';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {onRequestGet,onRequestPost} from '../functions/api/assistant-persona.js';
import {hashSecret} from '../functions/api/_auth.js';
import Core from '../workers/diamond-core/worker.js';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const origin='https://diamondchat.pages.dev',token='v'.repeat(43);
const html=read('index.html'),dialog=html.match(/<dialog id="diamondAssistantDialog"[\s\S]*?<\/dialog>/)?.[0];assert.ok(dialog);
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try {
 for (const width of [390,1366]){
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE users(id TEXT PRIMARY KEY);CREATE TABLE guest_sessions(token_hash TEXT PRIMARY KEY,owner_id TEXT,user_id TEXT,expires_at TEXT);CREATE TABLE diamond_identity_links(sub TEXT PRIMARY KEY,user_id TEXT UNIQUE);CREATE TABLE diamond_owner_premium_grants(sub TEXT PRIMARY KEY);CREATE TABLE auth_attempts(attempt_key TEXT PRIMARY KEY,count INTEGER,window_started_at TEXT);INSERT INTO users VALUES ('fixture');INSERT INTO diamond_identity_links VALUES ('fixture-sub','fixture');INSERT INTO diamond_owner_premium_grants VALUES ('fixture-sub');");
 db.exec(read('migrations/royce-threads.sql'));
 db.prepare("INSERT INTO guest_sessions VALUES (?,?,?,?)").run(await hashSecret(token),'fixture','fixture','2099-01-01T00:00:00Z');
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async first(){return db.prepare(sql).get(...this.args)||null},async run(){return{meta:{changes:Number(db.prepare(sql).run(...this.args).changes)}}}}}};
 const inference=[];
 const AI={async run(model,options){inference.push({model,options});const q=options.messages.at(-1).content;return {response:q==="I am building Suncoast."?"That sounds exciting. What are you building in Suncoast?":q==="What was its name?"?"Suncoast.":"You can keep going."}}};
 const env={DB,ASSISTANT:{fetch:(url,init)=>Core.fetch(new Request(url,init),{AI},{})}};
 const page=await browser.newPage({viewport:{width,height:850}});
 await page.setContent('<!doctype html><style>:root{--panel:#191713;--bg:#161412;--text:#f4f0e7;--gold:#d8b77e;--muted:#aaa;--line:#d8b77e33}</style><button id="support">Support</button><button id="royce">Royce</button>'+dialog);
 await page.addStyleTag({content:read('diamond-personal-assistants.css')});await page.addStyleTag({content:read('diamond-royce-call.css')});
 await page.addScriptTag({content:read('diamond-royce-call.js')});await page.addScriptTag({content:read('diamond-personal-assistants.js')});
 await page.exposeFunction('invokePersona',async(path,method,body)=>{
   const request=new Request(origin+path,{method,headers:{origin,cookie:'diamond_guest='+token,'content-type':'application/json'},...(body?{body}: {})});
   const response=await (method==='GET'?onRequestGet({request,env}):onRequestPost({request,env}));
   return {status:response.status,body:await response.json()};
 });
 await page.evaluate(()=>{
   window.recognitions=[];window.utterances=[];window.cancelled=0;
   class R{constructor(){recognitions.push(this)}start(){this.onstart?.()}abort(){this.aborted=true;this.onend?.()}finish(text){this.onresult?.({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:true})]});this.onend?.()}}
   class U{constructor(text){this.text=text}}
   Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:R});Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:U});
   Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speak(u){utterances.push(u);u.onstart?.()},cancel(){cancelled++}}});
   window.confirm=()=>true;
   window.fetch=async(path,init={})=>{const result=await invokePersona(path,init.method||'GET',init.body);return Response.json(result.body,{status:result.status})};
   window.panel=DiamondPersonaPanel.mount({dialog:document.getElementById('diamondAssistantDialog'),supportButton:document.getElementById('support'),royceButton:document.getElementById('royce'),isPremium:()=>true,getMemberKey:()=>'fixture'});
 });
 await page.locator('#royce').click();await page.getByRole('button',{name:'Call ROYES'}).click();
 await page.evaluate(()=>recognitions.at(-1).finish('I am building Suncoast.'));
 await page.waitForFunction(()=>utterances.length===1);
 assert.equal(await page.evaluate(()=>recognitions.length),1);assert.equal(await page.evaluate(()=>recognitions[0].aborted),true);
 await page.getByRole('button',{name:'Interrupt'}).click();assert.equal(await page.evaluate(()=>recognitions.length),2);
 await page.evaluate(()=>recognitions.at(-1).finish('What was its name?'));
 await page.waitForFunction(()=>utterances.length===2);
 assert.equal(await page.evaluate(()=>utterances[1].text),'Suncoast.');
 assert.deepEqual(inference[1].options.messages.slice(1).map(x=>x.content),['I am building Suncoast.','That sounds exciting. What are you building in Suncoast?','What was its name?']);
 assert.equal(inference[1].model,'@cf/ibm-granite/granite-4.0-h-micro');assert.equal(inference[1].options.max_tokens,420);
 await page.evaluate(()=>utterances.at(-1).onend());
 await page.getByRole('button',{name:'Mute microphone'}).click();
 assert.equal(await page.evaluate(()=>recognitions.at(-1).aborted),true);
 await page.getByRole('button',{name:'Unmute microphone'}).click();await page.getByRole('button',{name:'Hang up'}).click();
 assert.equal(await page.evaluate(()=>recognitions.at(-1).aborted),true);
 const row=db.prepare("SELECT turns_json FROM diamond_royce_threads WHERE sub='fixture-sub'").get();
 assert.equal(JSON.parse(row.turns_json).length,4);
 await page.close();db.close();console.log('PASS '+width+'px: browser voice turns -> real Premium session route -> shared Diamond Core -> synthetic inference -> spoken replies and durable follow-up context, interrupt, mute, hangup.');
 }
}finally{await browser.close()}
