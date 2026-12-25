import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const html=readFileSync("index.html","utf8");
const source=html.slice(html.indexOf("function displayDiamondId("),html.indexOf("function renderAccount()"));
test("DiamondChat displays full DIAMOND ID without modifying internal identity keys",()=>{
 const ctx={window:{}};vm.runInNewContext(source,ctx);
 assert.equal(ctx.displayDiamondId("fixturechat"),"fixturechat@Diamond.com");
 assert.equal(ctx.displayDiamondId("fixturechat@diamond.com"),"fixturechat@Diamond.com");
 assert.equal(ctx.displayDiamondId("someone@example.net"),"");
 assert.equal(ctx.displayDiamondId("<script>"),"");
 ctx.window.DiamondIdentity={formatId(value){assert.equal(value,"fixturechat");return value+"@Diamond.com";}};
 assert.equal(ctx.displayDiamondId("fixturechat"),"fixturechat@Diamond.com");
 assert.ok(html.includes('accountDiamondId?displayDiamondId(accountDiamondId):accountEmail'));
 assert.ok(html.includes('link.provider==="diamond"?displayDiamondId(link.identifier):link.identifier'));
 assert.ok(html.includes('applyChatIdentity(watchdogMemberVerified,d.diamondId||d.email||"")'));
});
