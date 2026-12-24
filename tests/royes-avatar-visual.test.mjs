import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source = readFileSync(new URL("../royes-avatar-visual.js",import.meta.url),"utf8");
const atlas = readFileSync(new URL("../assets/royes/face-expressions.png",import.meta.url));
class Element {
  constructor() {
    this.children=[]; this.dataset={}; this.isConnected=true; this.classes=new Set();
    this.classList={add:c=>this.classes.add(c),remove:c=>this.classes.delete(c)};
  }
  appendChild(e){this.children.push(e);e.parentNode=this;return e;}
  replaceChildren(...nodes){this.children.forEach(n=>n.parentNode=null);this.children=nodes;nodes.forEach(n=>n.parentNode=this);}
  setAttribute(){}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(e=>e!==this);this.parentNode=null;}
}
function fixture(){
  const timers=new Map(), images=[]; let id=0, reduced=false;
  const document={currentScript:{src:"https://diamondchat.test/royes-avatar-visual.js"},createElement:()=>new Element(),hidden:false};
  const window={location:{href:"https://diamondchat.test"},setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id;},clearTimeout:key=>timers.delete(key),matchMedia:()=>({matches:reduced})};
  class Image {set src(value){this.url=value;images.push(this);}}
  vm.runInNewContext(source,{document,window,Image,URL});
  const target=new Element(),fallback=new Element();target.appendChild(fallback);
  return {target,fallback,api:window.RoyesAvatarVisual,images,timers,reduce:()=>{reduced=true;}};
}
const face = target=>target.children[0].children[0].children[0];
test("generated atlas is an alpha PNG with equal 3x3 tiles",()=>{
  assert.equal(atlas.subarray(1,4).toString(),"PNG");
  const width=atlas.readUInt32BE(16),height=atlas.readUInt32BE(20);
  assert.equal(width,height); assert.equal(width%3,0); assert.ok(width>=900);
  assert.equal(atlas[25],6);
});
test("preload is non-destructive, error keeps the neutral fallback",()=>{
  const f=fixture();
  f.api.mount(f.target);
  assert.equal(f.target.children[0],f.fallback);
  assert.equal(f.images[0].url,"https://diamondchat.test/assets/royes/face-expressions.png");
  f.images[0].onerror();
  assert.equal(f.target.dataset.visualStatus,"fallback");
  assert.equal(f.target.children[0],f.fallback);
});
test("actual audio-energy selects mouth frames only while speaking",()=>{
  const f=fixture(); f.api.mount(f.target); f.api.render(f.target,"speaking",.8); f.images[0].onload();
  assert.equal(face(f.target).dataset.frame,"3");
  for(const [amplitude,frame] of [[.4,"4"],[.16,"2"],[0,"0"],[NaN,"0"]]){
    f.api.render(f.target,"speaking",amplitude);
    assert.equal(face(f.target).dataset.frame,frame);
  }
  f.api.render(f.target,"muted",.9); assert.equal(face(f.target).dataset.frame,"0");
  f.api.render(f.target,"thinking",.9); assert.equal(face(f.target).dataset.frame,"8");
  f.api.render(f.target,"happy",.9); assert.equal(face(f.target).dataset.frame,"5");
});
test("accessory changes are allowlisted and isolated per target",()=>{
  const f=fixture(); f.api.mount(f.target); f.images[0].onload();
  const root=f.target.children[0];
  assert.equal(root.dataset.glasses,"aviator"); assert.equal(root.dataset.earrings,"stud"); assert.equal(root.dataset.hat,"none");
  f.api.render(f.target,"idle",0,{hat:"cowboy",glasses:"none",earrings:"hoop"});
  assert.equal(root.dataset.hat,"cowboy"); assert.equal(root.dataset.glasses,"none"); assert.equal(root.dataset.earrings,"hoop");
  const other=new Element();f.api.mount(other);f.images[1].onload();
  assert.equal(other.children[0].dataset.glasses,"aviator");assert.equal(root.dataset.glasses,"none");
  f.api.render(f.target,"idle",0,{hat:"<script>",glasses:"INVALID",earrings:42});
  assert.equal(root.dataset.hat,"none");assert.equal(root.dataset.glasses,"aviator");assert.equal(root.dataset.earrings,"stud");
});
test("natural blink, reduced-motion behavior, and cleanup",()=>{
  const f=fixture(); f.api.mount(f.target);f.images[0].onload();
  const [key,job]=f.timers.entries().next().value; f.timers.delete(key);job.fn();
  assert.equal(face(f.target).dataset.frame,"1");
  const [clearKey,clearJob]=[...f.timers].find(([,j])=>j.ms===145);f.timers.delete(clearKey);clearJob.fn();
  assert.equal(face(f.target).dataset.frame,"0");
  f.reduce();f.api.render(f.target,"speaking",1);
  assert.equal(face(f.target).dataset.frame,"2");
  f.api.destroy(f.target);
  assert.equal(f.target.children.length,0);assert.equal(f.timers.size,0);
});
