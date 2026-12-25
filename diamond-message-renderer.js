/* Canonical Diamond reply renderer. Model text is untrusted; no HTML injection, execution, or network requests. */
(function(root){
"use strict";
const VERSION=1,MAX=64000,styled=new WeakSet();
function source(value){return typeof value==="string"?value.slice(0,MAX).replace(/\r\n?/g,"\n"):""}
function safeLink(value){
 if(typeof value!=="string"||value.length>1800||/[\u0000-\u0020\u007f\\]/.test(value))return null;
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||
 !/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(u.hostname)||
 /(?:^|\.)xn--|\.(?:local|localhost|internal|test|invalid|onion|example|home|lan)$/i.test(u.hostname))return null;return u.href}catch{return null}
}
function inline(value,depth=0){
 if(depth>4)return [{type:"text",text:value}];
 const tokens=[];let buffer="";
 const flush=()=>{if(buffer){tokens.push({type:"text",text:buffer});buffer=""}};
 const boundary=i=>i===0||/[\s([{:>“"']/u.test(value[i-1]);
 const endToken=(marker,from)=>{let at=value.indexOf(marker,from);while(at>=0&&at>0&&value[at-1]==="\\")at=value.indexOf(marker,at+marker.length);return at};
 for(let i=0;i<value.length;){
  const c=value[i];
  if(c==="\\"&&i+1<value.length&&/[\\*_\x60\[\]()#!]/.test(value[i+1])){buffer+=value[i+1];i+=2;continue}
  if(c==="\x60"){const end=endToken("\x60",i+1);if(end>i+1){flush();tokens.push({type:"code",text:value.slice(i+1,end)});i=end+1;continue}}
  const marker=value.startsWith("**",i)?"**":value.startsWith("__",i)?"__":null;
  if(marker&&boundary(i)&&value[i+2]&&!/\s/.test(value[i+2])){
   const end=endToken(marker,i+2);
   if(end>i+2&&!/\s/.test(value[end-1])){flush();tokens.push({type:"strong",children:inline(value.slice(i+2,end),depth+1)});i=end+2;continue}
  }
  if(c==="*"&&!value.startsWith("**",i)&&boundary(i)&&value[i+1]&&!/\s/.test(value[i+1])){
   const end=endToken("*",i+1);
   if(end>i+1&&!/\s/.test(value[end-1])&&(end+1===value.length||/[\s.,!?;:)]/.test(value[end+1]))){flush();tokens.push({type:"em",children:inline(value.slice(i+1,end),depth+1)});i=end+1;continue}
  }
  if(c==="!"&&value[i+1]==="["){const image=value.slice(i,i+2100).match(/^!\[([^\]\n]{0,200})\]\(([^()\s]{1,1800})\)/);if(image){buffer+=image[0];i+=image[0].length;continue}}
  if(c==="["&&(i===0||value[i-1]!=="!")){
   const match=value.slice(i,i+2100).match(/^\[([^\]\n]{1,200})\]\(([^()\s]{1,1800})\)/);
   if(match){const href=safeLink(match[2]);if(href){flush();tokens.push({type:"link",href,children:inline(match[1],depth+1)});i+=match[0].length;continue}buffer+=match[0];i+=match[0].length;continue}
  }
  if(value.startsWith("https://",i)&&boundary(i)){
   const match=value.slice(i,i+1800).match(/^https:\/\/[^\s<>"'\x60\[\]]+/);
   if(match){const raw=match[0].replace(/[.,!?;)]+$/,""),href=safeLink(raw);if(href){flush();tokens.push({type:"link",href,children:[{type:"text",text:raw}]});i+=raw.length;continue}}
  }
  buffer+=c;i++;
 }
 flush();return tokens;
}
function blocks(value){
 const lines=source(value).split("\n"),result=[];let i=0;
 const fence=line=>line.match(/^\s*\x60\x60\x60(?:\s*([A-Za-z0-9_+-]{1,32}))?\s*$/);
 const heading=line=>line.match(/^\s*(#{1,6})\s+(.+)$/);
 const list=line=>line.match(/^\s*(?:(\d{1,4})\.\s+|[-+*]\s+)(.+)$/);
 const special=line=>!line.trim()||fence(line)||heading(line)||list(line);
 while(i<lines.length){const line=lines[i];if(!line.trim()){i++;continue}
  const start=fence(line);if(start){const code=[];i++;while(i<lines.length&&!/^\s*\x60\x60\x60\s*$/.test(lines[i]))code.push(lines[i++]);const closed=i<lines.length;if(closed)i++;result.push({type:"codeBlock",closed,language:start[1]||"",text:code.join("\n")});continue}
  const h=heading(line);if(h){result.push({type:"heading",level:Math.max(3,Math.min(6,h[1].length+2)),children:inline(h[2])});i++;continue}
  const first=list(line);if(first){const ordered=!!first[1],items=[],start=ordered?Math.max(1,Number(first[1])):1;while(i<lines.length){const item=list(lines[i]);if(!item||!!item[1]!==ordered)break;items.push(inline(item[2]));i++}result.push({type:"list",ordered,start,items});continue}
  const paragraph=[inline(line)];i++;while(i<lines.length&&!special(lines[i]))paragraph.push(inline(lines[i++]));result.push({type:"paragraph",lines:paragraph});
 }
 return result;
}
function inlineText(tokens){return tokens.map(token=>token.children?inlineText(token.children):token.text||"").join("")}
function plainBlocks(parsed){return parsed.map(block=>{
 if(block.type==="codeBlock")return block.text;
 if(block.type==="heading")return inlineText(block.children);
 if(block.type==="list")return block.items.map((item,i)=>(block.ordered?String(block.start+i)+". ":"• ")+inlineText(item)).join("\n");
 return block.lines.map(inlineText).join("\n");
 }).join("\n\n")}
function plainText(value){return plainBlocks(blocks(value))}
function style(doc,scope){
 if(styled.has(scope))return;styled.add(scope);
 const node=doc.createElement("style");node.textContent=`
 .diamond-rendered-message{overflow-wrap:anywhere;line-height:1.55}
 .diamond-rendered-message p{margin:.3em 0 .65em;white-space:pre-wrap}
 .diamond-rendered-message> :first-child{margin-top:0}
 .diamond-rendered-message> :last-child{margin-bottom:0}
 .diamond-rendered-message h3,.diamond-rendered-message h4,.diamond-rendered-message h5,.diamond-rendered-message h6{font-size:1.05em;font-weight:700;margin:.85em 0 .38em;color:inherit}
 .diamond-rendered-message ul,.diamond-rendered-message ol{margin:.35em 0 .65em;padding-inline-start:1.55em;list-style-position:outside}
 .diamond-rendered-message li{margin:.2em 0;white-space:pre-wrap}
 .diamond-rendered-message strong{font-weight:700}
 .diamond-rendered-message code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.92em;white-space:pre-wrap;overflow-wrap:anywhere;background:rgba(170,150,110,.12);border-radius:4px;padding:.08em .24em}
 .diamond-rendered-message pre{margin:.55em 0;padding:10px 12px;border:1px solid rgba(170,150,110,.25);border-radius:10px;overflow:auto;scrollbar-width:none;background:rgba(170,150,110,.08);white-space:pre}
 .diamond-studio-draft{font:13px/1.5 system-ui;margin:6px 0 14px;white-space:normal}
 .diamond-roblox{display:flex;gap:8px;flex-wrap:wrap;max-width:440px}
 .diamond-roblox select{flex:1 1 120px;min-width:0;font:inherit;color:inherit;background:transparent;border:1px solid #b79050;border-radius:8px;padding:8px}
 .diamond-roblox option{color:#222;background:white}
 .diamond-roblox button{flex:1 1 155px}
 .diamond-roblox small{flex-basis:100%}
 .diamond-studio-draft summary{cursor:pointer;color:var(--gold,#d8b77e)}
 .diamond-studio-draft form{display:grid;gap:10px;padding:10px 0;max-width:440px;grid-template-columns:minmax(0,1fr)}
 .diamond-studio-draft :is(input,button){box-sizing:border-box;width:100%;display:block;min-height:40px;padding:8px;border-radius:8px;border:1px solid #b79050;background:transparent;color:inherit;font:inherit}
 .diamond-studio-draft button{cursor:pointer;background:#aa824522}
 .diamond-code-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:4px 0 10px}
 .diamond-code-actions button{border:1px solid rgba(170,150,110,.45);border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:.84em;padding:7px 10px;cursor:pointer}
 .diamond-code-actions button:focus-visible{outline:2px solid currentColor;outline-offset:2px}
 .diamond-code-actions span{font-size:.84em;flex-basis:100%}
 .diamond-rendered-message pre::-webkit-scrollbar{display:none}
 .diamond-rendered-message pre code{display:block;padding:0;background:none;white-space:pre;overflow-wrap:normal}
 .diamond-rendered-message a{color:var(--gold,#d8b77e);text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}
 .diamond-rendered-message a:focus-visible{outline:2px solid currentColor;outline-offset:2px}
 `;
 (scope===doc?doc.head:scope).appendChild(node);
}
function appendInline(parent,tokens,doc){
 for(const token of tokens){
  if(token.type==="text"){parent.appendChild(doc.createTextNode(token.text));continue}
  const el=doc.createElement(token.type==="link"?"a":token.type==="strong"?"strong":token.type==="em"?"em":"code");
  if(token.type==="link"){el.href=token.href;el.target="_blank";el.rel="noopener noreferrer";el.referrerPolicy="no-referrer";el.title=token.href}
  if(token.children)appendInline(el,token.children,doc);else el.textContent=token.text||"";
  parent.appendChild(el);
 }
}
function codeActions(doc,block){
 const box=doc.createElement("div"),copy=doc.createElement("button"),status=doc.createElement("span");
 box.className="diamond-code-actions";
 box.setAttribute("role","group");
 box.setAttribute("aria-label","Code block actions");
 status.setAttribute("role","status");
 copy.type="button";
 copy.textContent="Copy code";
 copy.addEventListener("click",async()=>{
  try{
   const clipboard=doc.defaultView?.navigator?.clipboard;
   if(!clipboard?.writeText)throw new Error("Clipboard unavailable");
   await clipboard.writeText(block.text);
   status.textContent="Code copied.";
  }catch{status.textContent="Could not copy automatically. Select the code to copy manually."}
 });
 box.appendChild(copy);
 if(/^(lua|luau|roblox)$/i.test(block.language)){
  const download=doc.createElement("button");
  download.type="button";
  download.textContent="Download .luau";
  download.addEventListener("click",()=>{
   const urls=doc.defaultView.URL;
   let url;
   try{
    url=urls.createObjectURL(new Blob([block.text],{type:"text/plain;charset=utf-8"}));
    const link=doc.createElement("a");
    link.href=url;
    link.download="DiamondScript.luau";
    link.click();
    status.textContent="Luau source downloaded. Review before running in Roblox Studio.";
   }catch{status.textContent="Could not download the file. Copy the code instead."}
   finally{if(url)doc.defaultView.setTimeout?.(()=>urls.revokeObjectURL(url),30000)}
  });
  box.appendChild(download);
 }
 box.appendChild(status);
 return box;
}
function robloxDownload(doc,text){
 const box=doc.createElement("div"),kind=doc.createElement("select"),button=doc.createElement("button");
 box.className="diamond-studio-draft diamond-roblox";
 kind.setAttribute("aria-label","Roblox script type");
 const types=["Script","LocalScript","ModuleScript"];
 for(const name of types){
  const option=doc.createElement("option");
  option.value=name;option.textContent=name;kind.appendChild(option);
 }
 button.type="button";button.textContent="Download .rbxmx";
 const help=doc.createElement("small");
 help.textContent="Roblox Studio · Review before enabling or requiring the script.";
 button.addEventListener("click",()=>{
  const type=kind.value;
  if(!types.includes(type))return;
  const source=text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const disabled=type==="ModuleScript"?"":'<bool name="Disabled">true</bool>';
  const xml='<roblox version="4"><Item class="'+type+'" referent="RBX1"><Properties>'+
   '<string name="Name">Diamond'+type+'</string>'+disabled+
   '<ProtectedString name="Source">'+source+'</ProtectedString></Properties></Item></roblox>';
  const link=doc.createElement("a"),url=URL.createObjectURL(new Blob([xml],{type:"application/octet-stream"}));
  link.href=url;link.download="Diamond"+type+".rbxmx";
  link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 });
 box.append(kind,button,help);
 return box;
}
function draftControl(doc,block){
 const details=doc.createElement("details");
 details.className="diamond-studio-draft";
 const summary=doc.createElement("summary");
 summary.textContent="Prepare Studio Agent commit";
 details.appendChild(summary);
 const form=doc.createElement("form");
 const field=(labelText,initial)=>{
  const label=doc.createElement("label"),input=doc.createElement("input");
  label.textContent=labelText;
  input.value=initial;input.required=true;input.autocomplete="off";input.spellcheck=false;
  label.appendChild(input);form.appendChild(label);return input;
 };
 const path=field("Project file path",/^(lua|luau)$/i.test(block.language)?"src/Module.luau":"");
 const base=field("Current commit ID or NEW for an empty project","");
 const message=field("Commit message","");
 message.maxLength=200;path.maxLength=240;
 const button=doc.createElement("button"),status=doc.createElement("div");
 button.type="submit";button.textContent="Download draft";
 status.setAttribute("role","status");
 status.textContent="Review the code above. This saves a JSON file locally. No code is run or sent.";
 form.append(button,status);details.appendChild(form);
 form.addEventListener("submit",event=>{
  event.preventDefault();
  const name=path.value.trim(),id=base.value.trim();
  if(!name.split("/").every(p=>/^[A-Za-z0-9_.-]+$/.test(p)&&![".","..",".git","__proto__","constructor","prototype"].includes(p.toLowerCase()))){
   status.textContent="Enter a relative file path without spaces or parent folders.";return;
  }
  if(id!=="NEW"&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)){
   status.textContent="Use the head ID from Studio Agent or NEW for an empty project.";return;
  }
  if(!message.value.trim()){status.textContent="Enter a commit message.";return}
  const draft={baseCommit:id==="NEW"?null:id,message:message.value.trim(),files:[{path:name,action:"write",content:block.text}]};
  const url=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:"application/json"}));
  const link=doc.createElement("a");link.href=url;link.download="diamond-studio.json";
  link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  status.textContent="Draft prepared. Submit it through Studio Agent to commit.";
 });
 return details;
}
function render(container,value){
 if(!container||!container.ownerDocument)return "";
 const doc=container.ownerDocument,scope=container.getRootNode?.()||doc,parsed=blocks(value);
 style(doc,scope);container.classList.add("diamond-rendered-message");container.replaceChildren();
 for(const block of parsed){let el;
  if(block.type==="codeBlock"){el=doc.createElement("pre");const code=doc.createElement("code");if(block.language)code.dataset.language=block.language;code.textContent=block.text;el.appendChild(code)}
  else if(block.type==="heading"){el=doc.createElement("h"+block.level);appendInline(el,block.children,doc)}
  else if(block.type==="list"){el=doc.createElement(block.ordered?"ol":"ul");if(block.ordered)el.start=block.start;for(const item of block.items){const li=doc.createElement("li");appendInline(li,item,doc);el.appendChild(li)}}
  else{el=doc.createElement("p");block.lines.forEach((line,index)=>{if(index)el.appendChild(doc.createElement("br"));appendInline(el,line,doc)})}
  container.appendChild(el);
  if(block.type==="codeBlock" && block.closed && block.text.trim() && value.length<=MAX &&
     doc.defaultView?.URL?.createObjectURL && !block.text.includes("\0") && new Blob([block.text]).size<=131072){
   container.appendChild(codeActions(doc,block));
   if(/^(lua|luau|roblox)$/i.test(block.language)&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff\ud800-\udfff]/u.test(block.text)){
    container.appendChild(robloxDownload(doc,block.text));
   }
   container.appendChild(draftControl(doc,block));
  }
 }
 return plainBlocks(parsed);
}
root.DiamondMessageRenderer=Object.freeze({version:VERSION,render,plainText,safeLink});
})(globalThis);
