import assert from "node:assert/strict";
import {readFileSync,existsSync,statSync} from "node:fs";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
const origin="https://diamondchat.install-fixture.test";
const root=resolve(new URL("../",import.meta.url).pathname);
const types={".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".gif":"image/gif", ".png":"image/png", ".json":"application/json", ".webmanifest":"application/json"};
const browser=await chromium.launch({headless:true});
function eq(a,b,label){assert.equal(a,b,label)}
async function fixture({mobile=false,member=true,apiReady=true}={}){
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:800},isMobile:mobile,hasTouch:mobile});
 let verified=member,ready=apiReady,ownerCalls=[],personaCalls=[];
 await ctx.route("**/*",async route=>{const url=new URL(route.request().url());if(![origin,"https://diamondchat.pages.dev"].includes(url.origin))return route.abort();
  const p=url.pathname;if(p==="/api/brand-logo")return route.fulfill({body:readFileSync(resolve(root,"diamondchat-original.gif")),contentType:"image/gif"});
  if(p.startsWith("/api/")){let obj={};let status=200;if(p==="/api/session")obj={ok:true};else if(p==="/api/auth/me")obj={authenticated:verified,diamondId:verified?"fixture@Diamond.com":null,entitlements:{premium:false}};else if(p==="/api/profile")obj={profile:{display_name:"Fixture"}};else if(p==="/api/conversations")obj={conversations:[]};else if(p==="/api/assistant-persona"){personaCalls.push(route.request().method());obj={error:"Standalone Support unavailable"};status=403;}else if(p==="/api/support-sites"){ownerCalls.push(route.request().method());obj=ready?{sites:[]}:{error:"Website registrations are not active yet. No site or widget has been enabled."};status=ready?200:503;}return route.fulfill({status,contentType:"application/json",body:JSON.stringify(obj)})}
  const file=resolve(root,p==="/"?"index.html":p.slice(1));if(!file.startsWith(root+"/")||!existsSync(file)||!statSync(file).isFile())return route.fulfill({status:404,body:""});return route.fulfill({contentType:types[extname(file)]||"application/octet-stream",body:readFileSync(file)});
 });
 const page=await ctx.newPage();page.setDefaultTimeout(8000);page.on("pageerror",error=>console.error("Fixture page error:",error.message));await page.goto(origin+"/",{waitUntil:"domcontentloaded"});await page.waitForFunction(()=>!!window.diamondInstallContext&&!!window.diamondSupportWorkspace,null,{timeout:8000});await page.waitForFunction(value=>document.getElementById("watchdog").hidden!==value,member,{timeout:8000});
 if(mobile){const devtools=await ctx.newCDPSession(page);await devtools.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:20,y:350}]});await devtools.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:180,y:350}]});await devtools.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await page.waitForFunction(()=>document.getElementById("sidebar").classList.contains("open"),null,{timeout:4000});}
 await page.locator("#diamondSupportLauncher").waitFor({state:"visible"});
 return {ctx,page,ownerCalls,personaCalls,setVerified(value){verified=value},setReady(value){ready=value}};
}
const support="#diamondSupportLauncher",watchdog="#watchdog",menu="#diamondInstallContextMenu",setup="dialog.diamond-support-owner",item=menu+" [role=menuitem]";
async function checkMenu(page){await page.locator(menu).waitFor({state:"visible"});const box=await page.locator(menu).boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=await page.evaluate(()=>innerWidth)+1&&box.y+box.height<=await page.evaluate(()=>innerHeight)+1);eq(await page.locator(item).textContent(),"Add to my website");}
async function checkSetup(page,kind){await page.locator(setup).waitFor({state:"visible"});await page.locator(setup+" [data-config]").waitFor({state:"visible"});eq(await page.locator(setup+' select[name="kind"]').inputValue(),kind);eq(await page.locator(setup+' input[name="origin"]').getAttribute("type"),"url");if(kind==="watchdog"){assert.ok(await page.locator(setup+" [data-appearance]").isVisible());eq(await page.locator(setup+' select[name="access"]').inputValue(),"host-member");}else assert.ok(await page.locator(setup+" [data-appearance]").isHidden());}
try{
 const f=await fixture(),p=f.page;
 eq(await p.locator(support+" img").getAttribute("src"),"/diamondchat-original.gif");assert.ok(await p.locator(support+" img").evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
 for(const [selector,kind] of [[support,"support"],[watchdog,"watchdog"]]){
  await p.locator(selector).click({button:"right"});await checkMenu(p);assert.ok(await p.locator("#diamondAssistantDialog").isHidden());await p.locator(item).click();await checkSetup(p,kind);await p.locator(setup+" [data-close]").click();
 }
 await p.locator(support).focus();await p.keyboard.press("Shift+F10");await checkMenu(p);await p.keyboard.press("Escape");assert.ok(await p.locator(menu).isHidden());eq(await p.evaluate(()=>document.activeElement.id),"diamondSupportLauncher");
 await p.locator(support).click();await checkSetup(p,"support");assert.ok(await p.locator("#diamondAssistantDialog").isHidden());assert.ok(await p.locator(setup+" [data-title]").getByText("Diamond Support · Website setup").isVisible());assert.equal(f.personaCalls.length,0);await p.locator(setup+" [data-close]").click();
 await p.locator(watchdog).click();await p.locator(".diamond-watchdog-dialog").waitFor({state:"visible"});await p.locator(".diamond-watchdog-dialog [data-close]").click();
 f.setReady(false);await p.locator(support).click({button:"right"});await p.locator(item).click();await p.locator(setup+" [data-status]").getByText("Website registrations are not active yet.",{exact:false}).waitFor();assert.ok(await p.locator(setup+" [data-config]").isHidden());assert.ok(f.ownerCalls.every(x=>x==="GET"));await p.locator(setup+" [data-close]").click();
 f.setVerified(false);await p.evaluate(()=>refreshAccount());await p.locator(watchdog).waitFor({state:"hidden"});await p.locator(support).click({button:"right"});assert.ok(await p.locator(menu).isHidden());const beforeGuest=f.ownerCalls.length;await p.locator(support).click();await p.locator(setup+" [data-guest]").waitFor({state:"visible"});assert.ok(await p.locator(setup+" [data-config]").isHidden());assert.ok(await p.locator("#diamondAssistantDialog").isHidden());eq(f.ownerCalls.length,beforeGuest);eq(f.personaCalls.length,0);await p.locator(setup+" [data-signin]").click();await p.locator("#accountPanel").waitFor({state:"visible"});await f.ctx.close();console.log("desktop actual DiamondChat: right-click, keyboard, Support original GIF, owner-only click, guest sign-in and disabled-service states passed");
 const mob=await fixture({mobile:true}),mp=mob.page;const cdp=await mob.ctx.newCDPSession(mp);
 async function hold(selector,move=false){const box=await mp.locator(selector).boundingBox(),x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});if(move)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+32,y:y+44}]});await new Promise(r=>setTimeout(r,650));if(move){assert.ok(await mp.locator(menu).isHidden());await cdp.send("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});return}await checkMenu(mp);await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});assert.ok(await mp.locator("#diamondAssistantDialog").isHidden());}
 await hold(support,true);await hold(support);await mp.locator(item).tap();await checkSetup(mp,"support");await mp.locator(setup+" [data-close]").tap();
 await hold(watchdog);await mp.locator(item).tap();await checkSetup(mp,"watchdog");await mp.locator(setup+" [data-close]").tap();
 await mp.locator(support).tap();await checkSetup(mp,"support");assert.ok(await mp.locator("#diamondAssistantDialog").isHidden());eq(mob.personaCalls.length,0);await mp.locator(setup+" [data-close]").tap();
 assert.ok(mob.ownerCalls.every(x=>x==="GET"));await mob.ctx.close();console.log("mobile Chromium actual touch: hold both opens matching setup, movement cancels, no post-hold assistant launch, normal tap opens owner setup, not conversation");
}finally{await browser.close()}
