import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
const ui=await readFile(new URL("../royes.js",import.meta.url),"utf8");
const floatCode=await readFile(new URL("../royes-float.js",import.meta.url),"utf8");
function fixture(){
  const ids=new Map(),inserts=[],window={},mounts={avatar:0,float:0,destroy:0},profile={character:"royce",hat:"none",glasses:"aviator",earrings:"stud",voicePreference:"default",assistantName:"ROYCE",pronouns:"he/him",overlayX:.92,overlayY:.82,overlayMinimized:false};
  class El{
    constructor(id){this._id=id;this.children=[];this.parentElement=null;this.hidden=true;this.dataset={};this.style={};this.value="";this.disabled=false;this.attributes={};if(id)ids.set(id,this)}
    set id(id){this._id=id;ids.set(id,this)}get id(){return this._id}
    set innerHTML(value){this.html=value;for(const m of value.matchAll(/id="([^"]+)"/g))this.appendChild(new El(m[1]))}
    appendChild(child){this.children.push(child);child.parentElement=this;return child}
    insertBefore(child,next){const at=this.children.indexOf(next);if(at<0)this.children.push(child);else this.children.splice(at,0,child);child.parentElement=this;return child}
    get nextSibling(){if(!this.parentElement)return null;return this.parentElement.children[this.parentElement.children.indexOf(this)+1]||null}
    insertAdjacentHTML(_pos,html){inserts.push(html);const matches=[...html.matchAll(/id="([^"]+)"/g)];if(!matches.length)return;const root=new El(matches[0][1]);this.appendChild(root);for(const m of matches.slice(1))root.appendChild(new El(m[1]));return root}
    addEventListener(){}focus(){}setAttribute(k,v){this.attributes[k]=v}removeAttribute(k){delete this.attributes[k]}replaceChildren(...items){this.children=items}
    remove(){for(const child of [...this.children])child.remove();if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(e=>e!==this);ids.delete(this.id)}
  }
  const body=new El("body"),nav=new El("nav");body.appendChild(nav);nav.appendChild(new El("library"));nav.appendChild(new El("watchdog"));body.appendChild(new El("topSettings"));
  const document={body,getElementById:id=>ids.get(id)||null,createElement:()=>new El(),querySelectorAll:()=>[],addEventListener(){},hidden:false};
  window.addEventListener=()=>{};window.RoyesFloat={mount(o){assert.equal(o.isEntitled(),true);mounts.float++;return {update(){},destroy(){mounts.destroy++}}}};
  window.RoyesAvatarVisual={mount(){},render(){},destroy(){},setCharacter(c){mounts.character=c}};
  const avatar={mount(){mounts.avatar++},addTarget(){},removeTarget(){},setAccessories(){},prepareAudio(){},endAudio(){},setThinking(){},react(){}};
  const fetch=async(path,init)=>{if(path.startsWith("/api/royes/profile")){if(init?.body){const body=JSON.parse(init.body);if(body.action==="character"){profile.character=body.character;profile.assistantName=body.character==="royes"?"ROYES":"ROYCE";profile.pronouns=body.character==="royes"?"she/her":"he/him"}}return Response.json({profile,voice:{}})}if(path.startsWith("/api/royes/tasks"))return Response.json({tasks:[]});throw Error("Unexpected fetch")};
  vm.runInNewContext(ui,{window,document,DiamondRoyesAvatar:avatar,fetch,Response,URL,navigator:{mediaDevices:{}},setTimeout,clearTimeout,confirm:()=>false});
  return {api:window.DiamondRoyes,ids,inserts,mounts,nav};
}
test("guest and unpaid member never mount ROYCE; only verified Premium mounts it above Watchdog, logout removes it",async()=>{
  const f=fixture();f.api.init({selectAssistant(){},openAccount(){},profileChanged(){}});
  assert.equal(f.ids.has("royesOpen"),false);assert.equal(f.ids.has("royesPanel"),false);assert.equal(f.mounts.avatar,0);assert.equal(f.mounts.float,0);assert.equal(f.api.hasVerifiedPremiumWakeAccess(),false);
  f.api.open();assert.equal(f.ids.get("diamondPremiumInfo").hidden,false);assert.doesNotMatch(f.inserts[0],/>ROYCE<|>ROYES<|id="royesCharacter"|id="royesPanel"|id="royesAvatar"/i);
  f.api.update({plan:"free",royes:false,modes:["auto"]},true);f.api.open();assert.equal(f.ids.has("royesOpen"),false);assert.equal(f.api.hasVerifiedPremiumWakeAccess(),false);
  f.api.update({plan:"premium",royes:true,modes:["auto","think"],voice:false,codingWorker:false},true);
  assert.equal(f.api.hasVerifiedPremiumWakeAccess(),true);assert.deepEqual(f.nav.children.map(x=>x.id),["library","royesOpen","watchdog"]);
  assert.deepEqual(Array.from(f.api.getVerifiedPremiumWakeNames()),["ROYCE","ROYES"]);assert.equal(f.api.getName(),"ROYCE");assert.equal(f.mounts.avatar,1);assert.equal(f.mounts.float,1);
  f.api.open();assert.equal(f.ids.get("royesPanel").hidden,false);assert.match(f.inserts.at(-1),/https:\/\/diamondcloud\.pages\.dev\/diamond\.gif/);
  f.ids.get("royesClose").onclick();assert.equal(f.ids.get("royesPanel").hidden,true);
  f.api.update({plan:"free",royes:false,modes:["auto"]},false);
  assert.equal(f.ids.has("royesPanel"),false);assert.equal(f.ids.has("royesOpen"),false);assert.equal(f.mounts.destroy,1);
  await new Promise(resolve=>setTimeout(resolve,0));
});
test("floating geometry is viewport-clamped, normalized and responsive to smaller screens",()=>{
  const window={};vm.runInNewContext(floatCode,{window});const g=window.RoyesFloat;
  const b=g.bounds({width:390,height:700,left:0,top:0},{width:124,height:180});
  const p=g.clampedPosition(2000,-100,b);assert.equal(p.x,b.maxX);assert.equal(p.y,b.minY);
  const f=g.fractionPosition(p,b);assert.equal(f.x,1);assert.equal(f.y,0);
  const shrunk=g.bounds({width:300,height:350,left:0,top:0},{width:124,height:180});const shifted=g.pixelPosition(f,shrunk);assert.equal(shifted.x,shrunk.maxX);assert.equal(shifted.y,shrunk.minY);
  const oversized=g.bounds({width:50,height:70,left:0,top:0},{width:124,height:180});assert.equal(oversized.maxX,oversized.minX);assert.equal(oversized.maxY,oversized.minY);
});
test("floating UI uses real pointer capture, keyboard and delegated call controls; no fake media",()=>{
 assert.match(floatCode,/setPointerCapture/);assert.match(floatCode,/pointermove/);assert.match(floatCode,/ArrowLeft/);
 assert.match(floatCode,/overlayX:fractions.x,overlayY:fractions.y/);assert.match(floatCode,/options.actions\[key\]/);
 assert.doesNotMatch(floatCode,/getUserMedia|speechSynthesis|setInterval.*speak/);
});

test("verified paid member can select either character; wake choice remains independent of visual profile",async()=>{
 const f=fixture();f.api.init({selectAssistant(){},openAccount(){},profileChanged(){}});f.api.update({plan:"premium",royes:true,modes:["auto"],voice:false,codingWorker:false},true);
 await new Promise(r=>setTimeout(r,0));assert.deepEqual(Array.from(f.api.getVerifiedPremiumWakeNames()),["ROYCE","ROYES"]);const select=f.ids.get("royesCharacter");assert.ok(select);select.value="royes";select.onchange();await new Promise(r=>setTimeout(r,10));assert.equal(f.api.getName(),"ROYES");assert.equal(f.mounts.character,"royes");assert.deepEqual(Array.from(f.api.getVerifiedPremiumWakeNames()),["ROYCE","ROYES"]);assert.equal(f.api.getVerifiedPremiumWakeProfile().pronunciation,"Royes");assert.match(f.ids.get("royesIdentityLabel").textContent,/Pronounced Royes · she\/her/);
 select.value="royce";select.onchange();await new Promise(r=>setTimeout(r,10));assert.equal(f.api.getName(),"ROYCE");assert.equal(f.mounts.character,"royce");assert.deepEqual(Array.from(f.api.getVerifiedPremiumWakeNames()),["ROYCE","ROYES"]);assert.equal(f.api.getVerifiedPremiumWakeProfile().pronunciation,"Royce");assert.match(f.ids.get("royesIdentityLabel").textContent,/Pronounced Royce · he\/him/);
 f.api.update({plan:"free",royes:false,modes:["auto"]},false);assert.equal(f.ids.has("royesCharacter"),false);assert.equal(f.api.hasVerifiedPremiumWakeAccess(),false);assert.deepEqual(Array.from(f.api.getVerifiedPremiumWakeNames()),[]);
});
