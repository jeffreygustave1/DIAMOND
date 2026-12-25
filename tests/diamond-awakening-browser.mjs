import {chromium} from 'playwright';
import {readFileSync,existsSync,statSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--no-sandbox']});
try {
 for (const width of [1366,390]){
 const page=await browser.newPage({viewport:{width,height:850}});
 const requests=[];let member=true;
 await page.addInitScript(()=>{
  window.recognitions=[];window.spoken=[];window.cancelled=0;window.consents=0;
  class R {constructor(){window.recognitions.push(this)}start(){this.onstart?.()}abort(){this.aborted=true;this.onend?.()}finish(text){this.onresult?.({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:true})]})}}
  class U {constructor(text){this.text=text}}
  Object.defineProperty(window,'SpeechRecognition',{value:R,configurable:true});
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:U,configurable:true});
  Object.defineProperty(window,'speechSynthesis',{value:{speak(u){window.spoken.push(u)},cancel(){window.cancelled++}},configurable:true});
  Object.defineProperty(navigator,'standalone',{value:true,configurable:true});
  window.confirm=()=>{window.consents++;return true};
 });
 await page.route('**/*',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path.startsWith('/api/')){
    if(path==='/api/chat'){requests.push(route.request().postDataJSON());return route.fulfill({json:{workspace:'member',answer:'A real API fixture answer.'}})}
    if(path==='/api/auth/me')return route.fulfill({json:{authenticated:member,diamondId:'fixture@Diamond.com',entitlements:{premium:true}}});
    return route.fulfill({json:{profile:{display_name:'Fixture'},conversations:[],authenticated:member}});
   }
   const filename=path==='/'?'index.html':path.slice(1);
   if(!filename.includes('..')&&existsSync(filename)&&statSync(filename).isFile())return route.fulfill({path:filename});
   return route.abort();
 });
 await page.goto('https://diamond-fixture.test/');
 await page.waitForFunction(()=>window.diamondWakeWorkspace&&document.getElementById('diamondWakeNameButton').hidden===false);
 if(width===390)await page.evaluate(()=>toggle(true));
 await page.locator('#prompt').fill('Keep this untouched');
 await page.locator('#diamondWakeButton').click();
 assert.equal(await page.locator('#diamondWakeTrace').evaluate(el=>el.classList.contains('active')),true);
 await page.evaluate(()=>recognitions.at(-1).finish('What time is it?'));
 await page.waitForFunction(()=>spoken.length===1);
 assert.match(await page.evaluate(()=>spoken[0].text),/^It’s \d/);
 assert.equal(requests.length,0);
 assert.equal(await page.locator('#prompt').inputValue(),'Keep this untouched');
 assert.equal(await page.evaluate(()=>recognitions.at(-1).aborted),true);
 await page.evaluate(()=>spoken[0].onend());
 assert.equal(await page.locator('#diamondWakeButton').getAttribute('aria-pressed'),'true');
 if(width===390)await page.evaluate(()=>toggle(false));
 assert.equal(await page.locator("#diamondWakeStop").isVisible(),true);
 assert.equal(await page.evaluate(()=>recognitions.length),2);
 await page.evaluate(()=>recognitions.at(-1).finish('What did you just tell me?'));
 await page.waitForFunction(()=>spoken.length===2);
 assert.equal(requests.length,1);
 assert.equal(requests[0].message,'What did you just tell me?');
 assert.equal(requests[0].regenerateOnly,true);
 assert.deepEqual(requests[0].images,[]);
 assert.match(requests[0].history[1].content,/It’s \d/);
 assert.equal(await page.locator('#prompt').inputValue(),'Keep this untouched');
 assert.match(await page.locator('#messages').innerText(),/A real API fixture answer/);
 await page.evaluate(()=>spoken[1].onend());
 await page.waitForTimeout(7150);
 assert.match(await page.locator('#diamondWakeStatus').innerText(),/Listening for/);
 await page.evaluate(()=>recognitions.at(-1).finish('ambient conversation'));
 assert.equal(requests.length,1);
 await page.evaluate(()=>recognitions.at(-1).finish('Hey Diamond, explain gravity'));
 await page.waitForFunction(()=>spoken.length===3);
 assert.equal(requests.length,2);
 assert.equal(requests[1].message,'explain gravity');
 assert.equal(await page.evaluate(()=>consents),1);
 await page.locator('#diamondWakeStop').click();
 assert.equal(await page.evaluate(()=>window.diamondWakeWorkspace.active),false);
 assert.equal(await page.locator('#diamondWakeStop').isVisible(),false);
 assert.ok(await page.evaluate(()=>cancelled>0));
 await page.close();console.log('PASS actual DiamondChat page: '+width+'px, local time, context follow-up without re-tap, 7-second expiry, wake-only after expiry, preserved draft, cancel.');
 }
}finally{await browser.close()}
