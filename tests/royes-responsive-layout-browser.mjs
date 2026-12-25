import {chromium} from 'playwright';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
// Exact approved baseline must be available in the local Git history.
const baselineRef='3847f348760f600ca5c108938786a663847379c9';
const baselineCss=execFileSync('git',['show',baselineRef+':diamond-premium-workspace.css']);
const baselineWorkspace=execFileSync('git',['show',baselineRef+':assets/royes/approved-workspace.mjs']);
import assert from 'node:assert/strict';
import {hashSecret} from '../functions/api/_auth.js';
import {onRequestGet} from '../functions/api/auth/me.js';
import {onRequestPost} from '../functions/api/chat.js';
import {onRequestGet as modelGet} from '../functions/api/royes/model.js';
const root=process.cwd(),origin='https://diamondchat.pages.dev',token='p'.repeat(43),db=new DatabaseSync(':memory:');
db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT);CREATE TABLE auth_attempts(attempt_key TEXT PRIMARY KEY,count INTEGER,window_started_at TEXT);CREATE TABLE conversations(id TEXT PRIMARY KEY,title TEXT,owner_id TEXT,created_at TEXT,updated_at TEXT);CREATE TABLE messages(id TEXT PRIMARY KEY,conversation_id TEXT,role TEXT,content TEXT,created_at TEXT);CREATE TABLE guest_sessions(token_hash TEXT PRIMARY KEY,owner_id TEXT,user_id TEXT,expires_at TEXT);CREATE TABLE diamond_identity_links(sub TEXT PRIMARY KEY,user_id TEXT,diamond_id TEXT);INSERT INTO users VALUES ('member','fixture@identity.invalid');INSERT INTO diamond_identity_links VALUES ('subject','member','fixture-id');`);db.exec(readFileSync('migrations/owner-premium.sql','utf8'));
db.prepare('INSERT INTO guest_sessions VALUES(?,?,?,?)').run(await hashSecret(token),'member','member','2099-01-01T00:00:00Z');
const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async first(){return db.prepare(sql).get(...this.args)||null},async all(){return {results:db.prepare(sql).all(...this.args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...this.args).changes)}}}}}};
const newAsset=process.env.DIAMOND_ROYES_SEATED_TEST_FILE;const seated=newAsset?readFileSync(newAsset):null;const privateDir=process.env.DIAMOND_ROYCE_PRIVATE_TEST_DIR;const rig=privateDir?readFileSync(join(privateDir,'royce-hd-rig-v1.glb')):null,portrait=privateDir?readFileSync(join(privateDir,'royce-approved-portrait-v1.png')):null;
if(!seated)throw Error("Set DIAMOND_ROYES_SEATED_TEST_FILE to the reviewed private PNG");
const storage={get:async key=>{assert.equal(key,'royes-approved-seated-v1.png');return seated.buffer.slice(seated.byteOffset,seated.byteOffset+seated.byteLength)}};
const assetURL=origin+'/api/royes/model?character=royes&format=seated';
assert.equal((await modelGet({request:new Request(assetURL),env:{DB,ROYES_MODEL_KV:storage}})).status,403);
assert.equal((await modelGet({request:new Request(assetURL,{headers:{cookie:'diamond_guest='+token}}),env:{DB,ROYES_MODEL_KV:storage}})).status,403);
const binary=process.env.DIAMOND_CHROMIUM_MODULE?(await import(process.env.DIAMOND_CHROMIUM_MODULE)).default:null;const browser=await chromium.launch({headless:true,...(process.env.EDGE_QA?{executablePath:process.env.EDGE_QA}:{}),...(binary?{executablePath:await binary.executablePath()}:{}),args:[...(binary?binary.args.filter(a=>!['--disable-web-security','--allow-running-insecure-content','--disable-site-isolation-trials'].includes(a)):[]),'--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const baseline=new Map();try{for(const [width,height] of [[320,640],[390,844],[430,932],[1366,768],[1536,864],[1920,1080],[2560,1440]]){for(const old of (width<1000||width===1366?[true,false]:[false])){const reduced=false;
 db.exec('DELETE FROM diamond_owner_premium_grants;DELETE FROM auth_attempts');db.prepare('UPDATE guest_sessions SET expires_at=?').run('2099-01-01T00:00:00Z');let requests=[],inference=[],premiumChecks=0,modelCalls=0;const p=await browser.newPage({viewport:{width,height},reducedMotion:reduced?'reduce':'no-preference'});p.on('pageerror',e=>console.log('pageerror',String(e).slice(0,200)));
 await p.addInitScript(()=>{window.recognitions=[];window.utterances=[];window.callDelays=[];const timer=window.setTimeout.bind(window);window.setTimeout=(fn,ms,...args)=>{callDelays.push(ms);return timer(fn,ms===300000?500:ms,...args)};class R{constructor(){recognitions.push(this)}start(){this.onstart?.()}abort(){this.aborted=true}finish(text){this.onresult?.({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:true})]});this.onend?.()}}class U{constructor(t){this.text=t}}Object.defineProperty(window,'SpeechRecognition',{value:R});Object.defineProperty(window,'SpeechSynthesisUtterance',{value:U});Object.defineProperty(window,'speechSynthesis',{value:{getVoices(){return [{name:'Microsoft Zira - English (United States)',lang:'en-US'},{name:'Default',lang:'en-US'}]},speak(u){utterances.push(u)},cancel(){}}});window.confirm=()=>true;});
 await p.route('**/*',async route=>{let u=new URL(route.request().url());if(u.origin!==origin)return route.fulfill({status:404,body:''});let path=u.pathname;if(path==='/api/auth/me'){if(u.searchParams.get("scope")==="premium-check")premiumChecks++;const r=await onRequestGet({request:new Request(origin+path+u.search,{headers:{cookie:'diamond_guest='+token}}),env:{DB}});return route.fulfill({status:r.status,json:await r.json()})}if(path==='/api/session')return route.fulfill({json:{ok:true}});if(path==='/api/profile')return route.fulfill({json:{profile:{display_name:'Fixture'}}});if(path==='/api/conversations')return route.fulfill({json:{conversations:[]}});if(path==='/api/royes/model'){modelCalls++;if(!seated||u.searchParams.get('format')!=='seated')return route.fulfill({status:503,json:{error:'Fixture omits private asset bytes'}});const r=await modelGet({request:new Request(u,{headers:{cookie:'diamond_guest='+token}}),env:{DB,ROYES_MODEL_KV:{get:async key=>{const buf=key==='royes-approved-seated-v1.png'?seated:key.endsWith('.part.000')?rig.subarray(0,2949120):key.endsWith('.part.001')?rig.subarray(2949120):portrait;return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)}}}});return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:Buffer.from(await r.arrayBuffer())})}if(path==='/api/chat'){const body=route.request().postDataJSON();requests.push(body);const req=new Request(origin+path,{method:'POST',headers:{origin,cookie:'diamond_guest='+token,'content-type':'application/json'},body:JSON.stringify(body)});const r=await onRequestPost({request:req,env:{DB,ASSISTANT:{fetch:async(url,init)=>{inference.push(JSON.parse(init.body));return Response.json({answer:'Shared main history reply'})}}}});return route.fulfill({status:r.status,json:await r.json()})}if(path.startsWith('/api/'))return route.fulfill({status:404,json:{}});if(old&&path==='/diamond-premium-workspace.css')return route.fulfill({body:baselineCss,contentType:'text/css'});if(old&&path==='/assets/royes/approved-workspace.mjs')return route.fulfill({body:baselineWorkspace,contentType:'text/javascript'});const f=join(root,path==='/'?'index.html':path);if(existsSync(f)&&statSync(f).isFile())return route.fulfill({path:f});return route.fulfill({status:404,body:''})});

 await p.goto(origin+'/');await p.waitForFunction(()=>window.diamondPremiumWorkspace&&document.querySelector('#accountOpen')?.textContent.includes('Fixture'));
 const card=p.locator('#diamondPremiumMain'),shortcut=p.locator('#diamondPremiumShortcut'),composer=p.locator('.composer'),call=p.getByRole('button',{name:'Call ROYES'});
 assert.equal(await card.isVisible(),false);assert.equal(await call.isVisible(),false);assert.equal(modelCalls,0);
 const normalBorder=await composer.evaluate(el=>getComputedStyle(el).borderTopColor);
 const frames=['#accountOpen .account-avatar','#profileAvatar','#plusButton','#send'];
 const styles=async()=>p.evaluate(ids=>ids.map(id=>{const e=document.querySelector(id),s=getComputedStyle(e);return [s.borderTopColor,s.outlineColor,s.outlineStyle]}),frames);
 const regularFrames=await styles();
 db.prepare('INSERT INTO diamond_owner_premium_grants VALUES(?,?)').run('subject',new Date().toISOString());
 await p.evaluate(()=>diamondPremiumWorkspace.verify());await p.waitForFunction(()=>diamondPremiumWorkspace.active);await p.waitForFunction(()=>document.querySelector('.royes-approved-background canvas'),{},{timeout:40000});
 const measure=()=>p.evaluate(()=>{
  const box=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
  const canvas=document.querySelector('.royes-approved-background canvas'),center=document.querySelector('#center'),composer=document.querySelector('.composer'),messages=document.querySelector('#messages');
  return {canvas:box(canvas),center:box(center),composer:box(composer),messages:box(messages),opacity:getComputedStyle(canvas).opacity,scrollTop:center.scrollTop,scrollHeight:center.scrollHeight,clientHeight:center.clientHeight,docWidth:document.documentElement.scrollWidth,windowWidth:innerWidth,pointer:getComputedStyle(canvas.parentElement).pointerEvents};
 });
 await p.waitForTimeout(500);const atRest=await measure();console.log('AT REST',width,height,old,JSON.stringify(atRest));assert.equal(atRest.pointer,'none');
 if(old){baseline.set(width,atRest);if(process.env.DIAMOND_PROFILE_SCREENSHOT_DIR&&(width===390||width===1366)){await p.locator("#prompt").fill("Can you help me design a modern Florida home?");await p.locator("#prompt").press("Enter");await p.getByText("Shared main history reply").waitFor();await p.screenshot({path:join(process.env.DIAMOND_PROFILE_SCREENSHOT_DIR,"before-"+width+".png")});}await p.close();continue;}
 if(width<1000){const a=baseline.get(width).canvas,b=atRest.canvas;for(const key of ['x','y','w','h'])assert.ok(Math.abs(a[key]-b[key])<=2,JSON.stringify({key,a,b}));}
 else{assert.ok(atRest.canvas.x>=atRest.center.x+atRest.center.w*.48,JSON.stringify(atRest));assert.ok(atRest.canvas.bottom<=atRest.center.bottom+1&&atRest.canvas.y>=atRest.center.y-1&&atRest.canvas.right<=atRest.center.right+1,JSON.stringify(atRest));assert.ok(atRest.canvas.h>=Math.min(atRest.center.h*.75,atRest.center.w*.6),JSON.stringify(atRest));}
 // Actual chat submission using a synthetic signed member and genuine chat handler,
 // then fill its existing message DOM to create a long transcript without paid calls.
 await p.locator('#prompt').fill('Typed main message');await p.locator('#prompt').press('Enter');await p.getByText('Shared main history reply').waitFor();
 await p.evaluate(()=>{
  for(let i=0;i<24;i++)current.messages.push({role:i%2?'assistant':'user',text:('Long transcript message '+i+' for responsive layout. ').repeat(12)});
  renderMessages({scroll:false});
  document.querySelector('#center').scrollTo({top:0,behavior:'instant'});
 });
 await p.waitForTimeout(400);
 const top=await measure();if(process.env.DIAMOND_PROFILE_SCREENSHOT_DIR&&(width===390||width===1366))await p.screenshot({path:join(process.env.DIAMOND_PROFILE_SCREENSHOT_DIR,"after-"+width+"-top.png")});
 const bubbleStyles=await p.evaluate(()=>[...document.querySelectorAll('#messages .bubble')].slice(0,2).map(e=>({background:getComputedStyle(e).backgroundColor,border:getComputedStyle(e).borderTopWidth,color:getComputedStyle(e).color})));
 for(const a of bubbleStyles){assert.equal(a.background,'rgba(0, 0, 0, 0)');assert.equal(a.border,'0px');}
 assert.ok(top.scrollHeight>top.clientHeight*2,JSON.stringify(top));
 await p.evaluate(()=>document.querySelector('#center').scrollTo({top:100000,behavior:'instant'}));await p.waitForTimeout(500);const bottom=await measure();if(process.env.DIAMOND_PROFILE_SCREENSHOT_DIR&&(width===390||width===1366))await p.screenshot({path:join(process.env.DIAMOND_PROFILE_SCREENSHOT_DIR,"after-"+width+"-bottom.png")});
 assert.ok(bottom.scrollTop>100,JSON.stringify(bottom));for(const key of ['x','y','w','h'])assert.ok(Math.abs(top.canvas[key]-bottom.canvas[key])<=2,JSON.stringify({key,top,bottom}));assert.ok(bottom.docWidth<=width+1);
 if(width>=1000){assert.ok(top.messages.right<=top.canvas.x+1,JSON.stringify(top));assert.ok(top.composer.right<=top.canvas.x+1,JSON.stringify(top));}
 assert.equal(await p.locator('.composer').count(),1);assert.equal(await card.isVisible(),false);
 if(width<1000)await p.evaluate(()=>toggle(true));await shortcut.click();await card.waitFor();await p.locator('.royes-approved-stage canvas').waitFor();assert.equal(await p.locator('.royes-approved-stage canvas').count(),1);assert.equal(await p.locator('.royes-approved-background').count(),0);await card.getByRole('button',{name:'Close ROYES profile'}).click();await card.waitFor({state:'hidden'});await p.waitForFunction(()=>document.querySelector('.royes-approved-background canvas'));
 if(width===390||width===1366){
  if(width<1000)await p.evaluate(()=>toggle(true));
  await shortcut.click();await card.waitFor();await call.click();
  await p.waitForFunction(()=>document.body.dataset.premiumCallActive==='true');
  assert.equal(await p.locator('#center').isVisible(),false);assert.equal(await composer.isVisible(),false);
  await p.locator('.royes-approved-stage canvas').waitFor();
  await p.getByRole('button',{name:'Hang up'}).click();await card.waitFor({state:'hidden'});
  await p.locator('.royes-approved-background canvas').waitFor();assert.equal(await composer.isVisible(),true);
 }
 db.exec('DELETE FROM diamond_owner_premium_grants');await p.evaluate(()=>diamondPremiumWorkspace.verify());await p.waitForFunction(()=>!diamondPremiumWorkspace.active);assert.equal(await p.locator('.royes-approved-background').count(),0);assert.equal(await composer.evaluate(el=>getComputedStyle(el).borderTopColor),normalBorder);
 console.log('PASS',width,height,JSON.stringify({canvas:top.canvas,messages:top.messages,scrollTop:bottom.scrollTop,styles:bubbleStyles}));
 await p.close();
 }}
}finally{await browser.close();db.close()}