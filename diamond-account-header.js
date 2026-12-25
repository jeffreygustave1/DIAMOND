/* Shared account header. This is presentation only: hosts supply current
 * verified identity and existing sign-in/profile callbacks. No token, account,
 * upload, memory or entitlement state is created here. */
(function(root){
 "use strict";
 const logo="https://diamondchat.pages.dev/api/brand-logo";
 const avatar=v=>typeof v==="string"&&v.length<=3000000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)?v:"";
 function state(getState){try{const s=getState?.();return s?.member===true?{member:true,name:String(s.name||"Member").trim().slice(0,60),avatar:avatar(s.avatar)}:{member:false,name:"Guest",avatar:""};}catch{return{member:false,name:"Guest",avatar:""}}}
 function mount({container,getState,onSignIn,onSignUp,onProfile,onSignOut}={}){
  if(!container||container.dataset.diamondAccountHeader)return null;
  const doc=container.ownerDocument,button=doc.createElement("button"),image=doc.createElement("img"),dialog=doc.createElement("dialog"),title=doc.createElement("strong"),actions=doc.createElement("div");
  container.dataset.diamondAccountHeader="true";button.type="button";button.className="diamond-account-header-button";button.setAttribute("aria-haspopup","dialog");button.setAttribute("aria-expanded","false");image.alt="";button.append(image);
  dialog.className="diamond-account-header-menu";dialog.setAttribute("aria-label","DIAMOND account");dialog.append(title,actions);container.replaceChildren(button,dialog);
  function close(){if(dialog.open)dialog.close();button.setAttribute("aria-expanded","false");}
  function action(label,callback){if(typeof callback!=="function")return;const b=doc.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",e=>{e.stopPropagation();close();callback();});actions.append(b);}
  function refresh(){const s=state(getState);button.setAttribute("aria-label",s.member?"Open account for "+s.name:"Open guest account menu");button.classList.toggle("diamond-account-has-avatar",!!s.avatar);button.toggleAttribute("data-diamondchat-logo-slot",!s.avatar);const src=s.avatar||logo;if(image.getAttribute("src")!==src)image.src=src;title.textContent=s.member?s.name:"Guest workspace";actions.replaceChildren();if(s.member){action("Your profile",onProfile);action("Sign out",onSignOut);if(!onProfile){const p=doc.createElement("p");p.textContent="Profile editing is unavailable here.";actions.append(p);}}else{action("Sign in",onSignIn);action("Sign up",onSignUp||onSignIn);const p=doc.createElement("p");p.textContent="Guest chat is temporary; member memory requires a verified account.";actions.append(p);}}
  button.addEventListener("click",e=>{e.stopPropagation();refresh();if(dialog.open){close();return;}if(typeof dialog.showModal!=="function")return;dialog.showModal();button.setAttribute("aria-expanded","true");const r=button.getBoundingClientRect();const w=dialog.offsetWidth,h=dialog.offsetHeight;dialog.style.left=Math.max(8,Math.min(r.left,root.innerWidth-w-8))+"px";dialog.style.top=Math.max(8,Math.min(r.bottom+6,root.innerHeight-h-8))+"px";});
  dialog.addEventListener("close",()=>button.setAttribute("aria-expanded","false"));dialog.addEventListener("click",e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();});
  image.addEventListener("error",()=>{if(image.getAttribute("src")!==logo){image.src=logo;button.classList.remove("diamond-account-has-avatar");}});
  refresh();return{refresh,close};
 }
 root.DiamondAccountHeader=Object.freeze({mount,verifiedAvatar:avatar});
})(globalThis);