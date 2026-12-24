import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=readFileSync(new URL("../royes-avatar-visual.js",import.meta.url),"utf8");
const portrait=readFileSync(new URL("../assets/royes/portrait-default.png",import.meta.url));
class Element{constructor(){this.children=[];this.dataset={};this.classList={add(){},remove(){}}}appendChild(x){this.children.push(x);x.parentNode=this}replaceChildren(...x){this.children=x;x.forEach(y=>y.parentNode=this)}setAttribute(){}remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(x=>x!==this);this.parentNode=null}}
function fixture(){const images=[];class Image extends Element{set src(s){this.url=s;images.push(this)}};const window={location:{href:"https://diamondchat.test/"}};const document={currentScript:{src:"https://diamondchat.test/royes-avatar-visual.js"}};vm.runInNewContext(source,{window,document,Image,URL});const target=new Element(),placeholder=new Element();target.appendChild(placeholder);return {api:window.RoyesAvatarVisual,images,target,placeholder}}
test("approved transparent portrait PNG exists",()=>{assert.equal(portrait.subarray(1,4).toString(),"PNG");assert.equal(portrait[25],6)});
test("loads exact approved still only after preload, does not fake audio poses",()=>{const f=fixture();f.api.mount(f.target);assert.equal(f.target.children[0],f.placeholder);assert.match(f.images[0].url,/portrait-default\.png$/);f.images[0].onload();const image=f.target.children[0];for(const [state,level] of [["speaking",.9],["happy",0],["thinking",0]]){f.api.render(f.target,state,level,{hat:"cowboy"});assert.equal(f.target.children[0],image);assert.equal(f.target.dataset.royceVisualState,state)}assert.equal(f.target.dataset.visualStatus,"static-portrait");f.api.destroy(f.target);assert.equal(f.target.children.length,0)});
test("failed preload retains neutral fallback",()=>{const f=fixture();f.api.mount(f.target);f.images[0].onerror();assert.equal(f.target.children[0],f.placeholder);assert.equal(f.target.dataset.visualStatus,"fallback")});
