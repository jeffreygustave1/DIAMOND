import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
const identity=html.slice(html.indexOf("function memberPicture("),html.indexOf("function renderMessages("));
const escapeFn=html.match(/function esc\(s\)\{[^\n]+\}/)[0];
const render=new Function("authenticated","memberDisplayName","memberProfilePicture",escapeFn+";function formatText(text){return esc(text)};"+identity+";return renderMessageIdentity");
test("guest uses a readable name, never another profile or letter Y",()=>{
 const row=render(false,"Private name","data:image/png;base64,AAAA")({role:"user",text:"Hello"});
 assert.match(row,/>Guest</);assert.doesNotMatch(row,/Private name|data:image|>Y</);
});
test("assistant identity is canonical animated DiamondChat, with optical slot",()=>{
 const row=render(false,"","")({role:"assistant",text:"Hi"});
 assert.match(row,/data-diamondchat-logo-slot/);assert.match(row,/src="\/api\/brand-logo"/);assert.match(row,/>DIAMOND</);
});
test("verified member identity escapes name and allows only safe data profile images",()=>{
 const row=render(true,"<My Name>","data:image/png;base64,AAAA")({role:"user",text:"Hi"});
 assert.match(row,/&lt;My Name&gt;/);assert.match(row,/data:image\/png;base64,AAAA/);
 assert.doesNotMatch(render(true,"Member","javascript:evil")({role:"user",text:"Hi"}),/javascript:evil/);
});
test("member identity is cleared on workspace change and late profile fetch is gated",()=>{
 assert.match(html,/nextKey!==chatMemberKey\)\{memberDisplayName="";memberProfilePicture=""/);
 assert.match(html,/profileResponse.ok&&authenticated&&profileEpoch===chatWorkspaceEpoch/);
});
