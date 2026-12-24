import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const code=readFileSync(new URL("../diamond-support-widget.js",import.meta.url),"utf8");
function fixture(kind){
 const root={children:[],appendChild(el){this.children.push(el)},append(...els){this.children.push(...els)}};
 let mount,shadowMode,panel,field,form;const calls=[],messageActions=[];
 const node=tag=>({tag,children:[],attrs:{},dataset:{},style:{},hidden:false,textContent:"",className:"",value:"",append(...els){this.children.push(...els)},appendChild(el){this.children.push(el)},replaceChildren(...els){this.children=els},after(){},focus(){},setAttribute(k,v){this.attrs[k]=v},attachShadow(opt){shadowMode=opt.mode;return root},querySelector(){return node("placeholder")}});
 const doc={readyState:"complete",currentScript:{dataset:{site:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",kind},src:"https://diamondchat.pages.dev/diamond-support-widget.js"},head:node("head"),body:node("body"),createTextNode:t=>({textContent:t}),addEventListener(){},getElementById(){return null},querySelector(){return null},createElement(tag){if(tag!=="section")return node(tag);panel=node(tag);field=node("textarea");form=node("form");form.requestSubmit=()=>form.onsubmit({preventDefault(){}});const map={strong:node("strong"),header:node("header"),".notice":node("p"),'[role="status"]':node("p"),"[data-close]":node("button"),"[data-turns]":node("div"),"[data-versions]":node("div"),"[data-diamond-options-slot]":node("div"),textarea:field,form};panel.querySelector=key=>map[key]||node("placeholder");return panel}};
 const window={DiamondComposer:{mount(args){mount=args;return {reset(){}}}},DiamondMessageActions:{attach(row,args){messageActions.push(args)}}};
 const fetch=async(url,o)=>{const body=JSON.parse(o.body);calls.push({url:String(url),body,credentials:o.credentials});return {ok:true,json:async()=>body.action==="config"?{kind,name:"Verified site",access:"public",placement:"bottom-right"}:{answer:"Approved fixture reply"}}};
 vm.runInNewContext(code,{document:doc,window,fetch,URL,location:{origin:"https://owner.example.com"},Error,console});
 return {root,calls,messageActions,get mount(){return mount},get shadowMode(){return shadowMode},get panel(){return panel},get field(){return field},get form(){return form}};
}
for(const kind of ["support","assistant"])test(kind+" closed ShadowRoot mounts same restricted hosted composer and preserves site-scoped transport",async()=>{
 const f=fixture(kind);await new Promise(setImmediate);
 assert.equal(f.shadowMode,"closed");assert.equal(f.calls.length,1);assert.equal(f.calls[0].body.action,"config");assert.equal(f.calls[0].credentials,"omit");assert.equal(f.mount.allowModes,false);assert.equal(f.mount.allowVoice,false);assert.equal(f.mount.allowScreen,false);assert.equal(f.mount.isMember(),false);assert.equal(f.mount.draft,f.field);assert.equal(f.mount.container,f.panel.querySelector("[data-diamond-options-slot]"));
 const link=f.root.children.find(x=>x.tag==="link");assert.equal(link.href,"https://diamondchat.pages.dev/diamond-composer.css");assert.match(code,/https:\/\/diamondchat.pages.dev\/diamond-composer\.js/);assert.doesNotMatch(code,/<button type="submit">Ask<\/button>/);
 f.field.value="Fixture question";await f.mount.onSend();assert.equal(f.calls.length,2);assert.equal(f.calls[1].body.question,"Fixture question");assert.equal(f.calls[1].credentials,"omit");assert.ok(f.calls[1].url.includes("site=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"));assert.equal(f.field.value,"");assert.equal(f.messageActions[0].role,"user");assert.equal(typeof f.messageActions[0].onEdit,"function");assert.equal(f.messageActions[1].role,"assistant");assert.equal(f.messageActions[1].onEdit,undefined);assert.equal(typeof f.messageActions[1].onRegenerate,"function");await f.messageActions[1].onRegenerate();assert.equal(f.calls.length,3);assert.equal(f.calls[2].body.question,"Fixture question");
});
