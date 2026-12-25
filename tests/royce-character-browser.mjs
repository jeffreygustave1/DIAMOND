// Private fixture browser verification; not included in production deployment.
// Run with DIAMOND_ROYCE_PRIVATE_TEST_DIR and PLAYWRIGHT_MODULE pointing to private assets and local Playwright.
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {once} from "node:events";
import {DatabaseSync} from "node:sqlite";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {onRequestGet} from "../functions/api/royes/model.js";
import {hashSecret} from "../functions/api/_auth.js";
const dir=process.env.DIAMOND_ROYCE_PRIVATE_TEST_DIR,playwrightPath=process.env.PLAYWRIGHT_MODULE;
assert.ok(dir&&playwrightPath,"Private approved assets and local Playwright must be provided.");
const {chromium}=await import(pathToFileURL(playwrightPath).href);
const actual=Object.fromEntries(["royce-hd-rig-v1.glb","royce-approved-portrait-v1.png"].map(k=>[k,readFileSync(join(dir,k))]));
const token="a".repeat(43),raw=new DatabaseSync(":memory:");raw.exec(`CREATE TABLE users(id TEXT PRIMARY KEY); CREATE TABLE guest_sessions(token_hash TEXT PRIMARY KEY,owner_id TEXT,user_id TEXT,expires_at TEXT);
CREATE TABLE diamond_identity_links(sub TEXT PRIMARY KEY,user_id TEXT UNIQUE); CREATE TABLE diamond_owner_premium_grants(sub TEXT PRIMARY KEY);
CREATE TABLE auth_attempts(attempt_key TEXT PRIMARY KEY,count INTEGER,window_started_at TEXT); INSERT INTO users VALUES('owner'); INSERT INTO diamond_identity_links VALUES('one','owner'); INSERT INTO diamond_owner_premium_grants VALUES('one');`);
raw.prepare("INSERT INTO guest_sessions VALUES (?, 'owner','owner','2099-01-01T00:00:00Z')").run(await hashSecret(token));
const calls=[];const dataFor=name=>name.endsWith(".part.000")?actual["royce-hd-rig-v1.glb"].subarray(0,2949120):name.endsWith(".part.001")?actual["royce-hd-rig-v1.glb"].subarray(2949120):actual[name];const env={DB:{prepare(sql){return {args:[],bind(...args){this.args=args;return this;},async first(){return raw.prepare(sql).get(...this.args)||null}}}},ROYES_MODEL_KV:{async get(name){calls.push(name);const b=dataFor(name);return b?.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}}};
const html=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/diamond-royce-character.css"><link rel="stylesheet" href="/diamond-personal-assistants.css"><style>body{background:#1c1816;color:#e8e0d0;font-family:system-ui}button[hidden]{display:none}.nav{width:190px}.diamond-persona-dialog{background:#202020;color:#ded6c8}</style><nav class="nav"><button id="diamondRoyceLauncher" class="diamond-persona-launch" hidden disabled><span class="diamond-persona-icon"></span><span>Royce</span></button></nav><dialog id="dia" class="diamond-persona-dialog"><div class="diamond-persona-heading"><span id="diamondPersonaIcon"></span><div><h2>Royce</h2><p>Premium</p></div><button>×</button></div><div class="diamond-persona-transcript">Private conversation</div></dialog><script src="/diamond-royce-character.js"></script><script>let premium=false,member="";const btn=document.querySelector("#diamondRoyceLauncher"),dialog=document.querySelector("#dia");const controller=DiamondRoyceCharacter.mount({dialog,royceButton:btn,isPremium:()=>premium,getMemberKey:()=>member});window.testControls={login(){premium=true;member="owner";btn.hidden=false;btn.disabled=false;controller.sync()},open(){dialog.dataset.assistant="royce";dialog.showModal()},support(){dialog.close();dialog.dataset.assistant="support";dialog.querySelector("#diamondPersonaIcon").textContent="Support";dialog.showModal()},close(){dialog.close()},logout(){premium=false;member="";btn.hidden=true;btn.disabled=true;controller.sync()},destroy(){controller.destroy()}};</script>`;
const staticPaths=new Set(["/diamond-royce-character.js","/diamond-royce-character.css","/diamond-personal-assistants.css","/assets/royes/true3d/royce-scene.mjs","/assets/royes/true3d/actions.mjs","/assets/royes/true3d/vendor/three.module.js","/assets/royes/true3d/vendor/GLTFLoader.js","/assets/royes/true3d/vendor/BufferGeometryUtils.js"]);
const server=createServer(async(req,res)=>{
 try{const u=new URL(req.url,`http://127.0.0.1:${server.address().port}`);if(u.pathname==="/api/royes/model"){
 const response=await onRequestGet({request:new Request(u,{headers:req.headers}),env});res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;}
 if(u.pathname==="/"){res.writeHead(200,{"content-type":"text/html; charset=utf-8"});res.end(html);return;}
 if(!staticPaths.has(u.pathname)){res.writeHead(404);res.end();return;}res.writeHead(200,{"content-type":u.pathname.endsWith(".css")?"text/css; charset=utf-8":"text/javascript; charset=utf-8"});res.end(readFileSync(new URL(".."+u.pathname,import.meta.url)));
 }catch(e){res.writeHead(500);res.end();console.error(e.message);}
});
server.listen(0,"127.0.0.1");await once(server,"listening");const base=`http://127.0.0.1:${server.address().port}`;
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.DIAMOND_BROWSER_EXEC||undefined,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader","--no-sandbox"]});
 const context=await browser.newContext({viewport:{width:1280,height:820}});const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base);await page.waitForTimeout(300);assert.equal(calls.length,0);assert.equal(await page.locator("canvas").count(),0);
 await context.addCookies([{name:"diamond_guest",value:token,url:base,httpOnly:true}]);await page.evaluate(()=>testControls.login());
 await page.waitForFunction(()=>document.querySelector("#diamondRoyceLauncher .diamond-persona-icon")?.dataset.royceVisual==="real-3d",{},{timeout:40000});
 assert.equal(await page.locator("#diamondRoyceLauncher canvas").count(),1);assert.equal(calls.filter(x=>x.endsWith(".part.000")).length,1);
 await page.evaluate(()=>testControls.open());await page.waitForFunction(()=>document.querySelector(".diamond-royce-scene")?.dataset.royceVisual==="real-3d",{},{timeout:40000});
 assert.equal(await page.locator("#diamondRoyceLauncher canvas").count(),0);assert.equal(await page.locator(".diamond-royce-scene canvas").count(),1);assert.equal(await page.locator(".diamond-royce-character-status").textContent(),"Approved ROYCE · real articulated 3D");
 assert.equal(calls.filter(x=>x.endsWith(".part.000")).length,1,"reuse verified model bytes only for this member");
 await page.evaluate(()=>testControls.support());await page.waitForFunction(()=>document.querySelector(".diamond-royce-character").hidden);assert.equal(await page.locator("#diamondPersonaIcon").textContent(),"Support");
 await page.evaluate(()=>testControls.logout());await page.waitForTimeout(400);assert.equal(await page.locator(".diamond-royce-character canvas, #diamondRoyceLauncher canvas, #diamondRoyceLauncher img").count(),0);assert.equal(await page.locator("#diamondPersonaIcon").textContent(),"Support");assert.deepEqual(errors,[]);await context.close();
 console.log("Guest gate, verified Premium real 3D sidebar/panel, one local model fetch, Support isolation, logout cleanup: passed");
 const reduced=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});await reduced.addCookies([{name:"diamond_guest",value:token,url:base,httpOnly:true}]);const phone=await reduced.newPage();let modelBefore=calls.filter(x=>x.endsWith(".part.000")).length;await phone.goto(base);await phone.evaluate(()=>testControls.login());await phone.waitForFunction(()=>document.querySelector("#diamondRoyceLauncher .diamond-persona-icon")?.dataset.royceVisual==="portrait");await phone.evaluate(()=>testControls.open());await phone.waitForFunction(()=>document.querySelector(".diamond-royce-scene")?.dataset.royceVisual==="portrait");assert.equal(await phone.locator("canvas").count(),0);assert.equal(calls.filter(x=>x.endsWith(".part.000")).length,modelBefore);assert.match(await phone.locator(".diamond-royce-character-status").textContent(),/motion disabled/);await reduced.close();
 console.log("Mobile reduced motion: approved private portrait, no model fetch, no false animation: passed");
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));raw.close();}
