/* Canonical Diamond user-message actions. Host owns history edits and regeneration. */
(()=>{
 "use strict";
 const mounted=new WeakSet();
 function style(doc,scope=doc){
  if(scope.getElementById?.("diamond-message-actions-style")||scope.querySelector?.("#diamond-message-actions-style"))return;
  const s=doc.createElement("style");s.id="diamond-message-actions-style";s.textContent=`
  .diamond-user-message-actions{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin:7px 0 2px;opacity:1;visibility:visible}
  .diamond-user-message-actions button{display:inline-flex;align-items:center;gap:4px;min-height:32px;border:1px solid transparent;border-radius:8px;padding:5px 8px;background:transparent;color:inherit;opacity:.85;font:11px system-ui,sans-serif;cursor:pointer}
  .diamond-user-message-actions button:focus-visible{outline:2px solid #d8b77e;outline-offset:2px}
  .diamond-user-message-actions button:hover{background:rgba(170,150,110,.12);opacity:1}
  .diamond-user-message-actions button:disabled{opacity:.45;cursor:not-allowed}
  .diamond-conversation-scroll{scrollbar-width:none!important;-ms-overflow-style:none!important;scrollbar-gutter:auto!important;overscroll-behavior:contain}
  .diamond-conversation-scroll::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}
  .diamond-user-edit-dialog{font:14px system-ui,sans-serif;width:min(520px,calc(100vw - 34px));box-sizing:border-box;border:1px solid #b79050;border-radius:16px;padding:18px;background:var(--panel,#1b1916);color:var(--text,#f6eee3)}
  .diamond-user-edit-dialog::backdrop{background:#0009}
  .diamond-user-edit-dialog p{font-size:12px;line-height:1.5}
  .diamond-user-edit-dialog textarea{box-sizing:border-box;width:100%;min-height:120px;background:var(--bg,#171513);color:inherit;border:1px solid #b79050;padding:10px;border-radius:9px;resize:vertical;font:inherit}
  .diamond-user-edit-dialog .diamond-edit-buttons{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}
  .diamond-user-edit-dialog button{padding:10px;border:1px solid #b79050;border-radius:8px;background:#aa824522;color:inherit;font:inherit;cursor:pointer}
  .diamond-user-edit-dialog button[type=submit]{background:#d8b77e;color:#21190e}
  @media(pointer:coarse){.diamond-user-message-actions button{min-height:40px;padding:7px 9px}}
  `;
  (scope===doc?doc.head:scope).appendChild(s);
 }
 async function copyText(text,doc,host){
  try{await doc.defaultView.navigator.clipboard.writeText(text);return true}catch{}
  const field=doc.createElement("textarea");field.value=text;field.readOnly=true;field.style.cssText="position:fixed;left:-9999px;top:0;opacity:0";
  const last=doc.activeElement;(host||doc.body).appendChild(field);field.select();let ok=false;try{ok=doc.execCommand("copy")===true}catch{}field.remove();last?.focus?.();return ok;
 }
 function editPrompt(text,callback,status,doc,button,dialogHost,editMode){
  const dialog=doc.createElement("dialog");dialog.className="diamond-user-edit-dialog";dialog.setAttribute("aria-label","Edit your message");
  const form=doc.createElement("form");form.innerHTML='<h3>Edit your message</h3><p>Regenerate Diamond’s reply in a new branch. Your original conversation is preserved.</p><textarea aria-label="Edited message" required maxlength="32000"></textarea><p role="status" aria-live="polite"></p><div class="diamond-edit-buttons"><button type="button" data-cancel>Cancel</button><button type="submit">Regenerate</button></div>';
  dialog.appendChild(form);(dialogHost||doc.body).appendChild(dialog);const input=form.querySelector("textarea"),notice=form.querySelector("[role=status]"),save=form.querySelector("[type=submit]"),cancel=form.querySelector("[data-cancel]");input.value=text;if(editMode==='replace')form.querySelector('p').textContent='Regenerate this reply. The edited message and later replies in this session will be replaced.';
  cancel.onclick=()=>dialog.close();
  dialog.addEventListener("close",()=>{dialog.remove();if(button?.isConnected)button.focus?.()},{once:true});
  form.onsubmit=async e=>{e.preventDefault();const next=input.value.trim();if(!next)return;if(next===text.trim()){notice.textContent="Make a change before regenerating.";return}save.disabled=true;cancel.disabled=true;input.disabled=true;notice.textContent="Regenerating…";try{await callback(next);dialog.close();status(editMode==="replace"?"Message edited and reply regenerated.":"Message edited in a new branch.")}catch(error){notice.textContent=String(error?.message||"Could not regenerate. Try again.").slice(0,240);save.disabled=false;cancel.disabled=false;input.disabled=false}};
  dialog.showModal();input.focus();
 }
 function attach(container,{text,onEdit,onStatus,dialogHost=container,editMode="branch"}={}){
  if(!container||mounted.has(container)||typeof text!=="string")return null;
  mounted.add(container);const doc=container.ownerDocument;style(doc,container.getRootNode?.()||doc);const nav=doc.createElement("div");nav.className="diamond-user-message-actions";nav.setAttribute("role","group");nav.setAttribute("aria-label","Your message actions");
  const status=value=>{try{onStatus?.(value)}catch{};announcer.textContent=value};
  const announcer=doc.createElement("span");announcer.setAttribute("role","status");announcer.setAttribute("aria-live","polite");announcer.style.cssText="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)";
  function action(label,icon,fn){const b=doc.createElement("button");b.type="button";b.setAttribute("aria-label",label+" your message");b.title=label+" your message";const i=doc.createElement("span");i.textContent=icon;i.setAttribute("aria-hidden","true");b.append(i,doc.createTextNode(label));b.onclick=fn;nav.appendChild(b);return b}
  action("Copy","▣",async()=>status(await copyText(text,doc,dialogHost)?"Message copied.":"Clipboard unavailable; select the message to copy."));
  const edit=action("Edit","✎",()=>{if(typeof onEdit==="function")editPrompt(text,onEdit,status,doc,edit,dialogHost,editMode)});edit.disabled=typeof onEdit!=="function";
  action("Share","↗",async()=>{const navigator=doc.defaultView.navigator;if(typeof navigator.share==="function"){try{await navigator.share({text});status("Share completed.");return}catch(e){if(e?.name==="AbortError")return}}status(await copyText(text,doc,dialogHost)?"Message copied. Paste it where you want to share.":"Sharing unavailable; select the message to copy.")});
  nav.appendChild(announcer);container.appendChild(nav);return nav;
 }
 function hideScrollbars(element){if(!element)return;style(element.ownerDocument,element.getRootNode?.()||element.ownerDocument);element.classList.add("diamond-conversation-scroll");}
 globalThis.DiamondMessageActions=Object.freeze({version:1,attach,hideScrollbars,copyText});
})();
