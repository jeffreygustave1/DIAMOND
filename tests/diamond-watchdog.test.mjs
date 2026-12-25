import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import '../diamond-watchdog.js';
const {createCollector,version}=globalThis.DiamondWatchdog;
function fixture() {
  const handlers=new Map(), requests=[];
  let member=true;
  const fetch=async function(input,options){requests.push([input,options]);if(String(input).includes('throw'))throw new Error('password=SENSITIVE');return {ok:!String(input).includes('failure'),status:String(input).includes('failure')?503:200,type:'basic'}};
  const host={
    location:{origin:'https://example.com'},
    performance:{now:()=>123,getEntriesByType:()=>[{duration:42.3}]},
    fetch,addEventListener(type,handler){handlers.set(type,handler)},
    removeEventListener(type,handler){if(handlers.get(type)===handler)handlers.delete(type)}
  };
  const collector=createCollector(host,{isMember:()=>member});
  return {host,handlers,collector,requests,original:fetch,setMember:(value)=>{member=value}};
}
test('explicit member opt-in and guest gating: no recording or check request for guests',async()=>{
  const f=fixture();f.setMember(false);
  assert.equal(f.collector.start(),false);
  assert.equal(await f.collector.check(),null);
  assert.equal(f.collector.snapshot(),null);
  assert.equal(f.requests.length,0);assert.equal(f.host.fetch,f.original);
});
test('same-origin request outcomes and resource category only; no sensitive content',async()=>{
  const f=fixture();assert.equal(f.collector.start(),true);
  await f.host.fetch('https://example.com/failure?token=SENSITIVE',{body:'password=SENSITIVE'});
  await f.host.fetch('https://elsewhere.example/failure?q=HIDDEN');
  f.handlers.get('error')({target:{tagName:'SCRIPT',src:'https://example.com/private-file.js?token=secret'},message:'private secret'});
  f.handlers.get('unhandledrejection')({reason:'my password'});
  await assert.rejects(f.host.fetch('/throw'),/SENSITIVE/);
  const report=f.collector.snapshot(),serialized=JSON.stringify(report);
  assert.deepEqual(report.event_type_counts,{'http-failure':1,'resource-failure':1,'unhandled-rejection':1,'network-failure':1});
  assert.equal(report.recent_events[0].status,503);
  assert.equal(report.recent_events[1].resource,'script');
  assert.equal(report.page_load_ms,42);
  for(const term of ['SENSITIVE','HIDDEN','private-file','password','secret','token=','body','elsewhere'])assert.ok(!serialized.includes(term),term);
});
test('local diagnostics do not capture until consent and stop restores fetch',async()=>{
  const f=fixture();await f.host.fetch('/failure');
  assert.equal(f.collector.snapshot().event_count,0);
  f.collector.start();await f.host.fetch('/failure');f.collector.stop();
  assert.equal(f.host.fetch,f.original);await f.host.fetch('/failure');
  assert.equal(f.collector.snapshot().event_count,1);
});
test('manual check uses only fixed current-site public root, no cookies, redirects or bodies',async()=>{
  const f=fixture();const result=await f.collector.check('http://127.0.0.1');
  assert.equal(result.status,200);
  const [url,settings]=f.requests[0];assert.equal(url,'https://example.com/');
  assert.equal(settings.method,'HEAD');assert.equal(settings.credentials,'omit');assert.equal(settings.redirect,'error');
  assert.equal(settings.cache,'no-store');assert.equal(settings.body,undefined);
  assert.equal(f.collector.snapshot().event_type_counts['health-check'],1);
});
test('bounded reports, detached copies, sign-out removes recording and data',async()=>{
  const f=fixture();f.collector.start();
  for(let i=0;i<100;i++)f.handlers.get('error')({target:f.host,message:'secret'});
  const first=f.collector.snapshot();assert.equal(first.event_count,80);
  first.recent_events[0].type='FORGED';
  assert.equal(f.collector.snapshot().recent_events[0].type,'javascript-error');
  f.setMember(false);f.collector.syncEligibility();assert.equal(f.host.fetch,f.original);
  assert.equal(f.collector.snapshot(),null);
  f.setMember(true);assert.equal(f.collector.snapshot().event_count,0);
});
test('logout aborts an outstanding health request and does not write stale results',async()=>{
  let member=true, sig;
  const host={location:{origin:'https://example.com'},performance:{now:()=>1},fetch:(_url,opts)=>new Promise((_r,reject)=>{sig=opts.signal;sig.addEventListener('abort',()=>reject(new Error('aborted')),{once:true})})};
  const collector=createCollector(host,{isMember:()=>member});
  const active=collector.check();member=false;collector.syncEligibility();await active;
  assert.equal(sig.aborted,true);member=true;assert.equal(collector.snapshot().event_count,0);
});
test('workspace integration immediately follows library and shares canonical version',async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  assert.match(html,/<button id="library">[^<]+<\/button><button id="watchdog"/);
  assert.match(html,/window\.DiamondWatchdog\.mount\(/);
  // A public or free workspace must not load or render ROYES before Premium activation.
  assert.doesNotMatch(html,/royes-entry|royes-avatar|id="royesOpen"/i);
  assert.match(html,/id="watchdog"[^>]*aria-hidden="true" hidden disabled/);
  assert.match(html,/isMember:\(\)=>authenticated&&watchdogMemberVerified,hideWhenUnavailable:true/);
  assert.match(html,/watchdogMemberVerified=r\.ok&&d\?\.authenticated===true/);
  assert.match(html,/if\(action==="logout"\)\{?watchdogMemberVerified=false/);
  assert.match(html,/window\.diamondWatchdogWorkspace\?\.syncEligibility\(\)/);
  const manifest=JSON.parse(await readFile(new URL('../diamond-watchdog-manifest.json',import.meta.url),'utf8'));
  assert.equal(manifest.version,version);
  assert.equal(manifest.backgroundMonitoring,false);
  assert.equal(manifest.serverProxy,false);
  const headers=await readFile(new URL('../_headers',import.meta.url),'utf8');
  assert.match(headers,/\/diamond-watchdog\.js\s+Cache-Control: (?:no-store|public, no-cache, must-revalidate)(?:\r?\n|$)/);
});

function mockWorkspace(storage=new Map()) {
 let reads=0,writes=0;const make=()=>{const classes=new Set();return {dataset:{},classList:{add(v){classes.add(v)},toggle(v,force){if(force)classes.add(v);else classes.delete(v)},contains(v){return classes.has(v)}},attrs:{},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},listeners:{},addEventListener(name,fn){this.listeners[name]=fn},hidden:false,disabled:false,textContent:""}};
 const launch=make(),icon=make(),badge=make(),nodes=new Map();
 launch.querySelector=name=>name==="img"?icon:badge;
 const dialog=make();dialog.open=false;dialog.showModal=()=>{dialog.open=true};dialog.close=()=>{dialog.open=false;dialog.listeners.close?.()};dialog.querySelector=name=>{if(!nodes.has(name))nodes.set(name,make());return nodes.get(name)};
 const host={localStorage:{getItem(k){reads++;return storage.get(k)||null},setItem(k,v){writes++;storage.set(k,v)}},document:{getElementById:()=>null,createElement:tag=>tag==="dialog"?dialog:make(),head:{appendChild(){}},body:{appendChild(){}}},location:{origin:"https://example.com"},performance:{now:()=>1,getEntriesByType:()=>[]},fetch:async()=>({ok:true,status:200}),addEventListener(){},removeEventListener(){}};
 return {host,launch,dialog,nodes,badge,make,icon,storage,get reads(){return reads},get writes(){return writes}};
}
test('DiamondChat hidden-launch policy denies unknown/guests and closes on sign-out',()=>{
 const {host,launch,dialog,nodes}=mockWorkspace();let member=false;
 const mount=globalThis.DiamondWatchdog.mount({host,launchButton:launch,isMember:()=>member,hideWhenUnavailable:true});
 assert.equal(launch.hidden,true);assert.equal(launch.disabled,true);assert.equal(launch.attrs["aria-hidden"],"true");
 assert.equal(mount.open(),false);assert.equal(dialog.open,false);assert.equal(nodes.get("[data-locked]").hidden,true);
 member=true;mount.syncEligibility();assert.equal(launch.hidden,false);assert.equal(launch.disabled,false);assert.equal(launch.attrs["aria-hidden"],undefined);assert.equal(mount.open(),true);assert.equal(dialog.open,true);
 member=false;mount.syncEligibility();assert.equal(launch.hidden,true);assert.equal(mount.open(),false);assert.equal(dialog.open,false);assert.equal(nodes.get("[data-member]").hidden,true);
});
test('Lounge keeps its existing visible guest sign-in launcher unless it opts into hidden policy',()=>{
 const {host,launch,dialog,nodes}=mockWorkspace();
 const mount=globalThis.DiamondWatchdog.mount({host,launchButton:launch,isMember:()=>false});
 assert.equal(launch.hidden,false);assert.equal(mount.open(),true);assert.equal(dialog.open,true);assert.equal(nodes.get("[data-locked]").hidden,false);assert.equal(nodes.get("[data-member]").hidden,true);
});

test("secondary compact Watchdog launchers share one collector, verified member gate and focus handoff",()=>{
 const {host,launch,dialog,nodes,badge,make}=mockWorkspace();let member=false,before=0,restore=0;
 const control=globalThis.DiamondWatchdog.mount({host,launchButton:launch,isMember:()=>member,hideWhenUnavailable:true,compact:true});
 const second=make(),secondIcon=make(),secondBadge=make();second.querySelector=name=>name==="img"?secondIcon:secondBadge;
 assert.equal(control.addLauncher(second,{compact:true,beforeOpen:()=>{before++},restoreFocus:()=>{restore++}}),true);
 assert.equal(control.addLauncher(second),false);assert.equal(second.hidden,true);assert.equal(second.disabled,true);second.listeners.click();assert.equal(before,0);assert.equal(dialog.open,false);
 member=true;control.syncEligibility();assert.equal(second.hidden,false);second.listeners.click();assert.equal(before,1);assert.equal(dialog.open,true);assert.equal(badge.textContent,"");assert.equal(secondBadge.textContent,"");
 nodes.get("[data-start]").onclick();assert.match(badge.textContent,/● 0/);assert.equal(secondBadge.textContent,badge.textContent);
 control.close();assert.equal(restore,1);launch.listeners.click();assert.equal(dialog.open,true);assert.equal(before,1);assert.match(secondBadge.textContent,/● 0/);
 member=false;control.syncEligibility();assert.equal(second.hidden,true);assert.equal(launch.hidden,true);assert.equal(dialog.open,false);
});

test("Watchdog display preference defaults labeled, is member-only, syncs every launcher and restores after reload",()=>{
 const f=mockWorkspace();let member=false;
 const c=globalThis.DiamondWatchdog.mount({host:f.host,launchButton:f.launch,isMember:()=>member,hideWhenUnavailable:true,compact:true});
 const second=f.make(),image=f.make(),badge=f.make();second.querySelector=q=>q==="img"?image:badge;c.addLauncher(second,{compact:true});
 assert.equal(c.displayMode,"inline");assert.equal(f.reads,0);assert.equal(f.writes,0);assert.equal(c.setDisplayMode("icon"),false);assert.equal(f.launch.hidden,true);assert.equal(second.hidden,true);
 member=true;c.syncEligibility();assert.equal(c.displayMode,"inline");assert.equal(f.launch.dataset.dwDisplay,"inline");assert.equal(second.dataset.dwDisplay,"inline");
 const originalLogo=image.src;f.nodes.get("[data-display-icon]").onclick();assert.equal(c.displayMode,"icon");assert.equal(f.launch.dataset.dwDisplay,"icon");assert.equal(second.dataset.dwDisplay,"icon");assert.equal(second.classList.contains("dw-compact"),true);assert.equal(f.launch.classList.contains("dw-compact"),true);assert.equal(image.src,originalLogo);assert.equal(second.attrs["aria-label"],"Diamond Watchdog");assert.equal(f.writes,1);
 member=false;c.syncEligibility();assert.equal(f.launch.hidden,true);assert.equal(c.displayMode,"inline");assert.equal(f.writes,1);
 const reload=mockWorkspace(f.storage),again=globalThis.DiamondWatchdog.mount({host:reload.host,launchButton:reload.launch,isMember:()=>true,hideWhenUnavailable:true});assert.equal(again.displayMode,"icon");
 reload.nodes.get("[data-display-stacked]").onclick();assert.equal(again.displayMode,"stacked");assert.equal(reload.launch.classList.contains("dw-stacked"),true);assert.equal(reload.launch.dataset.dwDisplay,"stacked");
 reload.nodes.get("[data-display-inline]").onclick();assert.equal(again.displayMode,"inline");assert.equal(reload.launch.dataset.dwDisplay,"inline");assert.equal(again.open(),true);assert.equal(reload.dialog.open,true);
});
test("site owner fixed display is scoped to the registered launcher and visitors cannot mutate it",()=>{
 const f=mockWorkspace(),c=globalThis.DiamondWatchdog.mount({host:f.host,launchButton:f.launch,isMember:()=>true,displayMode:"icon",lockDisplayMode:true});
 assert.equal(c.displayMode,"icon");assert.equal(f.nodes.get("[data-display-controls]").hidden,true);assert.equal(c.setDisplayMode("inline"),false);assert.equal(f.writes,0);assert.equal(f.reads,0);
 const g=mockWorkspace(),stack=globalThis.DiamondWatchdog.mount({host:g.host,launchButton:g.launch,isMember:()=>true,defaultDisplayMode:"stacked"});assert.equal(stack.displayMode,"stacked");assert.equal(g.launch.classList.contains("dw-stacked"),true);
});

test("owner preview uses actual canonical animated art and all variants without mounting diagnostics",()=>{
 const f=mockWorkspace(),preview=f.make(),image=f.make(),badge=f.make();preview.ownerDocument=f.host.document;preview.querySelector=q=>q==="img"?image:badge;
 const original=f.host.fetch;
 for(const mode of ["icon","inline","stacked"]){assert.equal(globalThis.DiamondWatchdog.renderPreview(preview,mode),true);assert.equal(preview.dataset.dwDisplay,mode);assert.equal(preview.disabled,true);assert.match(image.src,/diamond-watchdog\.gif$/);assert.equal(preview.dataset.diamondWatchdogMounted,undefined);assert.equal(f.host.fetch,original)}
});

test("inline layout is explicitly one horizontal unbreakable unit and preserves original gem size",async()=>{
 const source=await readFile(new URL("../diamond-watchdog.js",import.meta.url),"utf8");
 assert.match(source,/button\.diamond-watchdog-launch\.dw-inline\{[^}]*display:inline-flex!important[^}]*flex-wrap:nowrap!important[^}]*min-width:max-content!important/);
 assert.match(source,/\.dw-inline>\.dw-wordmark\{[^}]*flex-direction:row!important[^}]*flex-wrap:nowrap!important[^}]*white-space:nowrap!important/);
 assert.match(source,/\.dw-inline>\.dw-wordmark>span\{[^}]*display:inline!important[^}]*white-space:nowrap!important/);
 assert.match(source,/\.dw-stacked>\.dw-wordmark\{[^}]*flex-direction:column!important/);
 assert.match(source,/\.diamond-watchdog-gem\{[^}]*width:32px;height:32px;flex:0 0 32px/);
});
