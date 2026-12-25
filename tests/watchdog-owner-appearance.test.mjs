import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";import vm from "node:vm";
import {config,watchdogDisplay} from "../functions/api/_support-site.js";
import {onRequest as widget} from "../functions/api/support-widget.js";
import {onRequest as ownerApi} from "../functions/api/support-sites.js";
const keypair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]),pub=await crypto.subtle.exportKey("jwk",keypair.publicKey),id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",other="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",origin="https://fixture.example.com";
const enc=b=>Buffer.from(b).toString("base64url");
async function signed(siteId=id,siteOrigin=origin,exp=Math.floor(Date.now()/1000)+90){const iat=Math.floor(Date.now()/1000);const h=enc(JSON.stringify({alg:"ES256"})),p=enc(JSON.stringify({aud:"diamond-support:"+siteId,origin:siteOrigin,iat,exp}));const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},keypair.privateKey,new TextEncoder().encode(h+"."+p));return h+"."+p+"."+enc(sig)}
test("all three owner Watchdog appearance modes are validated; guests cannot register public diagnostics",()=>{
 const base={kind:"watchdog",origin,name:"Fixture",faq:[],access:"host-member",publicKey:pub};
 for(const mode of ["icon","inline","stacked"]){assert.equal(watchdogDisplay(mode),mode);assert.equal(config({...base,watchdogDisplay:mode}).watchdogDisplay,mode)}
 assert.equal(config({...base,watchdogDisplay:"html"}),null);assert.equal(config({...base,access:"public"}),null);assert.equal(config(base).watchdogDisplay,"inline");
});
test("registered Watchdog config returns only server-owned appearance to matched verified host member",async()=>{
 const site={id,origin,kind:"watchdog",access:"host-member",public_key:JSON.stringify(pub),watchdog_display:"stacked",placement:"top-right",mount_id:"",owner_id:"not-public"};
 const env={SUPPORT_WIDGET_ENABLED:"yes",SUPPORT_DB:{prepare:()=>({bind:value=>({first:async()=>value===id?site:null})})}};
 const ask=(body,o=origin,siteId=id)=>widget({env,request:new Request("https://diamondchat.pages.dev/api/support-widget?site="+siteId,{method:"POST",headers:{Origin:o,"Content-Type":"application/json"},body:JSON.stringify(body)})});
 assert.equal((await ask({action:"watchdog-config"})).status,401);assert.equal((await ask({action:"watchdog-config",assertion:await signed()},origin,other)).status,403);assert.equal((await ask({action:"watchdog-config",assertion:await signed()},"https://other.example.com")).status,403);
 assert.equal((await ask({action:"watchdog-config",assertion:await signed(other)})).status,401);
 const ok=await ask({action:"watchdog-config",assertion:await signed(),displayMode:"icon"});assert.equal(ok.status,200);const cfg=await ok.json();assert.equal(cfg.displayMode,"stacked");assert.equal(cfg.placement,"top-right");assert.equal(cfg.kind,"watchdog");assert.ok(cfg.expiresAt>Date.now());assert.ok(!JSON.stringify(cfg).includes("not-public"));
 assert.equal((await ask({action:"ask",question:"Hello",assertion:await signed()})).status,401);
});
test("appearance update requires verified owned site and strict enum",async()=>{
 let writes=[],owner="owner-a",verified=1;
 const db={prepare(sql){return {bind(...args){return {first:async()=>sql.includes("guest_sessions")?{user_id:owner,owner_id:owner}:sql.includes("SELECT * FROM support_sites")&&args[0]===id&&args[1]==="owner-a"?{id,kind:"watchdog",verified}:null,run:async()=>writes.push({sql,args})}}}}};
 const call=(mode,siteId=id)=>ownerApi({env:{SUPPORT_WIDGET_ENABLED:"yes",DB:db,SUPPORT_DB:{prepare:db.prepare}},request:new Request("https://diamondchat.pages.dev/api/support-sites",{method:"POST",headers:{Origin:"https://diamondchat.pages.dev","Content-Type":"application/json",Cookie:"diamond_guest="+"a".repeat(48)},body:JSON.stringify({action:"appearance",id:siteId,watchdogDisplay:mode})})});
 assert.equal((await call("bogus")).status,400);verified=0;assert.equal((await call("icon")).status,400);verified=1;owner="other-owner";assert.equal((await call("icon")).status,404);owner="owner-a";assert.equal(writes.length,0);
 for(const mode of ["icon","inline","stacked"]){assert.equal((await call(mode)).status,200);assert.deepEqual(writes.at(-1).args,[mode,id,owner]);assert.match(writes.at(-1).sql,/id=\? AND owner_id=\? AND verified=1/)}
});
const widgetSource=readFileSync(new URL("../diamond-watchdog-widget.js",import.meta.url),"utf8");
function fixture(mode,member=true){let mounted,requests=[],synced=0;const el=()=>({style:{},attrs:{},children:[],setAttribute(k,v){this.attrs[k]=v},appendChild(c){this.children.push(c)}}),doc={readyState:"complete",currentScript:{dataset:{site:id}},body:el(),head:el(),createElement:el,getElementById:()=>null};
 const window={diamondSupportGetAssertion:member?async()=>"signed-fixture":undefined,DiamondWatchdog:{mount(opts){mounted=opts;return{syncEligibility(){synced++},open:()=>true}}},addEventListener(){}};
 const fetch=async(url,o)=>{requests.push({url:String(url),body:JSON.parse(o.body),credentials:o.credentials});return {ok:true,json:async()=>({kind:"watchdog",displayMode:mode,placement:"bottom-right",mountId:"",expiresAt:Date.now()+60000})}};
 vm.runInNewContext(widgetSource,{window,document:doc,URL,fetch,Date,setTimeout:()=>1,clearTimeout(){}});return{window,requests,get mounted(){return mounted},get synced(){return synced}};
}
test("installed widget renders three server-selected locked modes, no visitor local setter or unauthorized mount",async()=>{
 for(const mode of ["icon","inline","stacked"]){const f=fixture(mode);await new Promise(setImmediate);assert.equal(f.mounted.displayMode,mode);assert.equal(f.mounted.lockDisplayMode,true);assert.equal(f.mounted.hideWhenUnavailable,true);assert.equal(f.mounted.isMember(),true);assert.equal(f.requests.length,1);assert.equal(f.requests[0].credentials,"omit");assert.equal(f.requests[0].body.action,"watchdog-config");assert.equal(f.window.DiamondWatchdogEmbed.setDisplayMode,undefined);f.window.DiamondWatchdogEmbed.stop();assert.equal(f.mounted.isMember(),false)}
 const guest=fixture("icon",false);await new Promise(setImmediate);assert.equal(guest.mounted,undefined);assert.equal(guest.requests.length,0);
 const ui=readFileSync(new URL("../diamond-support-owner.js",import.meta.url),"utf8");assert.match(ui,/renderPreview/);assert.match(ui,/name="watchdogDisplay"/);assert.match(ui,/action:"appearance"/);assert.match(ui,/diamond-watchdog-widget\.js/);
});
