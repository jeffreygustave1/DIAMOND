/* One member-only install menu; desktop context-click, mobile hold, keyboard. */
(function(root){
"use strict";
function mount({support,watchdog,isMember,open,holdMs=550}={}){
  if(!support||!watchdog||typeof isMember!=="function"||typeof open!=="function")return null;
  const doc=support.ownerDocument,win=doc.defaultView,roles=new Map([[support,"support"],[watchdog,"watchdog"]]);
  const eligible=()=>{try{return isMember()===true}catch{return false}};
  const menu=doc.createElement("div");menu.className="diamond-install-context-menu";menu.id="diamondInstallContextMenu";menu.hidden=true;menu.setAttribute("role","menu");
  const item=doc.createElement("button");item.type="button";item.textContent="Add to my website";item.setAttribute("role","menuitem");menu.appendChild(item);doc.body.appendChild(menu);
  const style=doc.createElement("style");style.textContent=`#diamondInstallContextMenu[hidden]{display:none!important}#diamondInstallContextMenu{position:fixed;z-index:10000;padding:6px;border-radius:12px;background:var(--panel,#181512);border:1px solid #d5b98b80;box-shadow:0 8px 30px #0008;color:var(--text,#ede4cf);min-width:185px;max-width:calc(100vw - 16px);box-sizing:border-box}#diamondInstallContextMenu>button{display:block;width:100%;text-align:left;min-height:44px;padding:11px 13px;color:inherit;background:transparent;border:0;border-radius:8px;font:600 13px/1.3 system-ui,sans-serif;cursor:pointer}#diamondInstallContextMenu>button:hover,#diamondInstallContextMenu>button:focus-visible{background:#d5b98b25;outline:1px solid #d5b98b}#diamondSupportLauncher,#watchdog{-webkit-touch-callout:none;touch-action:manipulation;user-select:none}`;doc.head.appendChild(style);
  let anchor=null,press=null,timer=null,suppress=null;
  const clearHold=()=>{if(timer!==null){win.clearTimeout(timer);timer=null}};
  const resetPress=()=>{clearHold();press=null};
  function hide(restore=false){const previous=anchor;menu.hidden=true;anchor=null;if(restore&&previous&&previous.isConnected&&!previous.hidden&&!previous.disabled)previous.focus({preventScroll:true})}
  function show(button,x,y){if(!eligible()||button.hidden||button.disabled)return false;anchor=button;menu.setAttribute("aria-label",`Diamond ${roles.get(button)==="support"?"Support":"Watchdog"} website options`);menu.hidden=false;const r=menu.getBoundingClientRect(),v=win.visualViewport,viewW=v?.width||win.innerWidth,viewH=v?.height||win.innerHeight;menu.style.left=Math.max(8,Math.min(x,viewW-r.width-8))+"px";menu.style.top=Math.max(8,Math.min(y,viewH-r.height-8))+"px";item.focus({preventScroll:true});return true}
  function hold(button,event){
    if(!eligible()||!event.isPrimary||event.button!==0||!['touch','pen'].includes(event.pointerType))return;
    resetPress();suppress=null;press={button,id:event.pointerId,x:event.clientX,y:event.clientY,opened:false};
    const current=press;timer=win.setTimeout(()=>{timer=null;if(press!==current)return;current.opened=show(button,current.x+12,current.y+14);if(current.opened)suppress={button,until:Date.now()+1000};},holdMs);
  }
  function movement(event){if(press?.id!==event.pointerId||press.opened)return;if(Math.hypot(event.clientX-press.x,event.clientY-press.y)>10)resetPress()}
  function release(event){if(press?.id!==event.pointerId)return;if(press.opened){suppress={button:press.button,until:Date.now()+1000};if(event.cancelable)event.preventDefault()}resetPress()}
  function context(button,event){if(!eligible())return;event.preventDefault();const touch=press?.button===button||['touch','pen'].includes(event.pointerType);if(touch){clearHold();if(press)press.opened=true;suppress={button,until:Date.now()+1000}}const r=button.getBoundingClientRect();show(button,touch?event.clientX+12:event.clientX||r.left+8,touch?event.clientY+14:event.clientY||r.bottom+4)}
  for(const [button] of roles){
    button.setAttribute("aria-keyshortcuts","Shift+F10 ContextMenu");
    button.addEventListener("pointerdown",event=>{if(event.isPrimary&&event.button===0)suppress=null;hold(button,event)},{passive:true});
    button.addEventListener("contextmenu",event=>context(button,event));
    button.addEventListener("click",event=>{if(suppress?.button===button&&Date.now()<=suppress.until){suppress=null;event.preventDefault();event.stopImmediatePropagation()}},true);
    button.addEventListener("keydown",event=>{if(eligible()&&(event.key==="ContextMenu"||(event.shiftKey&&event.key==="F10"))){event.preventDefault();const r=button.getBoundingClientRect();show(button,r.left+8,r.bottom+4)}});
  }
  doc.addEventListener("pointermove",movement,{passive:true});doc.addEventListener("pointerup",release,{capture:true});doc.addEventListener("pointercancel",release,{capture:true});
  doc.addEventListener("scroll",()=>{if(press&&!press.opened)resetPress();if(anchor&&!press?.opened)hide()},{capture:true,passive:true});
  doc.addEventListener("pointerdown",event=>{if(anchor&&!menu.contains(event.target)&&!anchor.contains(event.target))hide()},{capture:true,passive:true});
  doc.addEventListener("keydown",event=>{if(anchor&&event.key==="Escape"){event.preventDefault();event.stopImmediatePropagation();hide(true)}else if(anchor&&event.key==="Tab")hide()},{capture:true});
  doc.addEventListener("focusin",event=>{if(anchor&&!menu.contains(event.target)&&!anchor.contains(event.target))hide()});win.addEventListener("resize",()=>hide());win.addEventListener("blur",()=>{resetPress();hide()});
  item.onclick=()=>{const kind=anchor&&roles.get(anchor);hide();if(kind&&eligible())open(kind)};
  function sync(){if(!eligible()){resetPress();hide();suppress=null}}sync();
  return Object.freeze({sync,close:()=>{resetPress();hide()}});
}
root.DiamondInstallContext=Object.freeze({mount});
})(globalThis);
