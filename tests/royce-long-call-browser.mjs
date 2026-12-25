import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const dialog=read('index.html').match(/<dialog id="diamondAssistantDialog"[\s\S]*?<\/dialog>/)?.[0];assert.ok(dialog);
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:390,height:850}});
 await page.setContent('<!doctype html><style>:root{--panel:#191713;--bg:#161412;--text:#f4f0e7;--gold:#d8b77e;--muted:#aaa;--line:#d8b77e33}</style><button id="support">Support</button><button id="royce">Royce</button>'+dialog);
 await page.addStyleTag({content:read('diamond-personal-assistants.css')});await page.addStyleTag({content:read('diamond-royce-call.css')});
 await page.addScriptTag({content:read('diamond-royce-call.js')});await page.addScriptTag({content:read('diamond-personal-assistants.js')});
 await page.evaluate(()=>{
  window.recognitions=[];window.verified=true;window.checks=0;window.member='fixture';window.delays=[];
  const timer=window.setTimeout.bind(window);window.setTimeout=(fn,ms)=>{delays.push(ms);return timer(fn,ms===300000?250:ms)};
  class R{constructor(){recognitions.push(this)}start(){this.onstart?.()}abort(){this.aborted=true;this.onend?.()}}
  class U{constructor(text){this.text=text}}
  Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:R});Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:U});Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speak(){},cancel(){}}});
  window.confirm=()=>true;
  window.fetch=async(path,init={})=>{
   if(path==='/api/assistant-persona?assistant=royce')return Response.json({assistant:'royce',messages:[]});
   if(path==='/api/auth/me?scope=premium-check'){checks++;return Response.json({authenticated:verified,entitlements:{premium:verified},diamondId:member})}
   throw Error('Unexpected route');
  };
  window.panel=DiamondPersonaPanel.mount({dialog:document.getElementById('diamondAssistantDialog'),supportButton:document.getElementById('support'),royceButton:document.getElementById('royce'),isPremium:()=>true,getMemberKey:()=>member});
 });
 await page.locator('#royce').click();await page.getByRole('button',{name:'Call ROYES'}).click();
 assert.equal(await page.evaluate(()=>delays.includes(18000000)),true);
 await page.getByRole('button',{name:'Mute microphone'}).click();
 await page.waitForFunction(()=>checks>=1);
 assert.equal(await page.getByRole('button',{name:'Hang up'}).isVisible(),true);
 assert.equal(await page.evaluate(()=>recognitions.length),1);
 await page.evaluate(()=>verified=false);await page.waitForFunction(()=>checks>=2);
 await page.waitForFunction(()=>document.querySelector('.diamond-royce-call-start').disabled);
 assert.equal(await page.getByRole('button',{name:'Hang up'}).isVisible(),false);
 assert.match(await page.locator('.diamond-royce-call-status').innerText(),/session ended/);
 assert.equal(await page.getByRole('button',{name:'Call ROYES'}).isDisabled(),true);
 await page.evaluate(()=>{member='';panel.sync();member='fixture';verified=true;panel.sync()});
 await page.locator('#royce').click();await page.getByRole('button',{name:'Call ROYES'}).click();
 assert.equal(await page.getByRole('button',{name:'Hang up'}).isVisible(),true);
 await page.getByRole('button',{name:'Hang up'}).click();assert.equal(await page.getByRole('button',{name:'Call ROYES'}).isEnabled(),true);
 console.log('PASS actual browser modal: five-hour expiry timer, 5-minute heartbeat (accelerated), account revocation while muted blocks re-call until re-authentication, hangup permits new call.');
}finally{await browser.close()}
