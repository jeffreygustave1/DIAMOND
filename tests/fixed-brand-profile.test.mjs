import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");

test("the sidebar's top-left logo is the original animated brand, independent of member state",()=>{
  const brand=html.match(/<div class="brand">([\s\S]*?)<\/div>/)?.[1]||"";
  assert.match(brand,/id="diamondWakeButton"[^>]*data-diamondchat-logo-slot[^>]*aria-pressed="false"[^>]*><img src="\/diamondchat-original\.gif"/);
  assert.match(brand,/data-diamond-wordmark>DIAMOND<\/span>/);
  assert.doesNotMatch(brand,/account|profile/i);
  assert.doesNotMatch(html,/diamondHeaderAccount|DiamondAccountHeader|diamond-account-header\.(?:js|css)/);
  assert.match(html,/DiamondWakeListener\.mount\(\{button:\$\("diamondWakeButton"\)/);
});
test("the bottom-left account button remains the personal avatar and profile menu entry",()=>{
  assert.match(html,/<div class="profile"><button id="accountOpen"/);
  assert.match(html,/renderSidebarAccount\(accountOpen,accountLabel,authenticated,memberPicture\(memberProfilePicture\)\)/);
  assert.match(html,/\$\("accountOpen"\)\.onclick=\(\)=>\{if\(\$\("accountPanel"\)\.hidden\)/);
  const createElement=tag=>({tag,children:[],setAttribute(k,v){this[k]=v;},appendChild(x){this.children.push(x);}});
  const ctx={document:{createElement}};
  vm.runInNewContext(html.match(/function renderSidebarAccount\([^\n]+/)[0],ctx);
  const button={setAttribute(){},replaceChildren(...children){this.children=children;}};
  const photo="data:image/png;base64,AAAA";
  ctx.renderSidebarAccount(button,"Verified member",true,photo);
  assert.equal(button.children[0].children[0].src,photo);
  ctx.renderSidebarAccount(button,"Guest workspace",false,photo);
  assert.equal(button.children[0].children.length,0);
  assert.equal(button.children[0].textContent,"G");
  ctx.renderSidebarAccount(button,"Member",true,"");
  assert.equal(button.children[0].textContent,"M");
});
