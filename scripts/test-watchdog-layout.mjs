import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {chromium} from "playwright";
const code=await readFile(new URL("../diamond-watchdog.js",import.meta.url),"utf8");
const browser=await chromium.launch({headless:true});
try{
 for(const width of [320,390,820,1366,1920]){
  const context=await browser.newContext({viewport:{width,height:800}});
  await context.route("**/*",route=>route.abort()); // fixture only, no real host/auth or diagnostics.
  const page=await context.newPage();
  await page.setContent(`<style>body{margin:0;font:14px system-ui}.host{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;padding:8px}.title{flex:1;min-width:0;overflow-wrap:anywhere}.host button{max-width:45%;flex-wrap:wrap}.host span{display:block;max-width:100%;overflow-wrap:anywhere}.host .dw-wordmark{display:block;white-space:normal}.host .dw-wordmark>span{display:block!important}.preview{margin:10px 0;width:100%}</style><header class="host"><div class="title">Diamond assistant</div><button id="launcher"></button></header><div class="preview"><button id="preview"></button></div><button id="guest"></button>`);
  await page.addScriptTag({content:code});
  const result=await page.evaluate(()=>{
   const launch=document.querySelector("#launcher"),preview=document.querySelector("#preview"),guest=document.querySelector("#guest");
   const mounted=DiamondWatchdog.mount({launchButton:launch,isMember:()=>true,defaultDisplayMode:"stacked",hideWhenUnavailable:true});
   const locked=DiamondWatchdog.mount({launchButton:guest,isMember:()=>false,hideWhenUnavailable:true});
   const measure=button=>{const [a,b]=button.querySelectorAll(".dw-wordmark>span"),g=button.querySelector(".diamond-watchdog-gem"),mark=button.querySelector(".dw-wordmark"),r=button.getBoundingClientRect(),gr=g.getBoundingClientRect(),ar=a.getBoundingClientRect(),br=b.getBoundingClientRect();return {mode:button.dataset.dwDisplay,button:{left:r.left,right:r.right,width:r.width},gem:{width:gr.width,height:gr.height},a:{left:ar.left,right:ar.right,top:ar.top,bottom:ar.bottom},b:{left:br.left,right:br.right,top:br.top,bottom:br.bottom},wordmark:getComputedStyle(mark).display,direction:getComputedStyle(mark).flexDirection,wrap:getComputedStyle(mark).flexWrap,hidden:mark.getClientRects().length===0,aria:button.getAttribute("aria-label")}};
   const rows=[];
   for(const mode of ["stacked","inline","icon"]){mounted.setDisplayMode(mode);DiamondWatchdog.renderPreview(preview,mode);rows.push({mode,host:measure(launch),preview:measure(preview)})}
   return {rows,guestHidden:guest.hidden,guestDisabled:guest.disabled,guestOpen:locked.open(),viewport:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth};
  });
  assert.equal(result.guestHidden,true);assert.equal(result.guestDisabled,true);assert.equal(result.guestOpen,false);assert.equal(result.overflow,false);
  for(const row of result.rows)for(const x of [row.host,row.preview]){
   assert.equal(x.gem.width,32);assert.equal(x.gem.height,32);assert.ok(x.button.right<=width+1);
   if(row.mode==="inline"){assert.ok(Math.abs(x.a.top-x.b.top)<2,"inline words share same baseline");assert.ok(x.b.left>=x.a.right,"inline second word is horizontal");assert.ok(x.b.right<=x.button.right+1,"inline words stay inside button");assert.ok(["flex","inline-flex"].includes(x.wordmark));assert.equal(x.direction,"row");assert.equal(x.wrap,"nowrap")}
   if(row.mode==="stacked"){assert.ok(x.b.top>=x.a.bottom-1,"stacked label is separate line")}
   if(row.mode==="icon"){assert.equal(x.hidden,true);assert.equal(x.button.width,44)}
   assert.ok(x.aria);
  }
  console.log("Watchdog 3 modes host and owner preview bounded at "+width+"px");
  await context.close();
 }
}finally{await browser.close()}
