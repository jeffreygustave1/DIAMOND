/* Diamond Support public FAQ widget — no cookies, monitoring, or private member data. */
(()=>{
 const script=document.currentScript,id=script?.dataset.site;
 if(!/^[a-f0-9-]{36}$/.test(id||""))return;
 const api=new URL("/api/support-widget",script.src);api.searchParams.set("site",id);
 const call=async body=>{const r=await fetch(api,{method:"POST",mode:"cors",credentials:"omit",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok)throw Error("Support is not available right now.");return r.json()};
 async function mount(){
 let cfg;try{cfg=await call({action:"config"})}catch{return}
 const host=document.createElement("div");const root=host.attachShadow({mode:"closed"});
 const style=document.createElement("style");style.textContent=`:host{position:fixed;bottom:20px;right:20px;z-index:2147483000;font:14px system-ui}button{font:inherit;cursor:pointer;padding:12px;border:1px solid #b79050;border-radius:12px;background:#d8b77e;color:#1f170b}section{width:min(340px,calc(100vw - 40px));max-height:80vh;overflow:auto;padding:16px;border:1px solid #b79050;border-radius:18px;background:#141310;color:#faf6ec;box-shadow:0 18px 50px #0006}section[hidden]{display:none}section.light{background:#fcf9f3;color:#242017}textarea{box-sizing:border-box;width:100%;margin:8px 0;padding:8px;border-radius:8px;resize:vertical;font:inherit}p{overflow-wrap:anywhere;white-space:pre-wrap}.notice{font-size:11px}header{display:flex;justify-content:space-between;align-items:center;gap:8px}`;
 root.appendChild(style);const launch=document.createElement("button");launch.textContent="◇ Diamond";launch.setAttribute("aria-expanded","false");
 const panel=document.createElement("section");panel.setAttribute("role","dialog");panel.setAttribute("aria-label","Diamond Support");panel.hidden=true;if(cfg.theme==="light")panel.className="light";
 panel.innerHTML='<header><strong></strong><button type="button" data-close aria-label="Close support">×</button></header><p class="notice">Powered by DiamondChat. Answers use this site’s public FAQs only. Do not share personal or payment details.</p><p role="status" aria-live="polite"></p><form><textarea aria-label="Your question" maxlength="500" rows="3" required></textarea><button type="submit">Ask</button></form>';
 const heading=panel.querySelector("strong"),gem=document.createElement("img");gem.src=new URL("/api/brand-logo",script.src).href;gem.alt="";gem.style.cssText="width:32px;height:32px;object-fit:contain;vertical-align:middle";heading.append(gem,document.createTextNode(" Diamond"));const website=document.createElement("p");website.textContent="Support for "+String(cfg.name||"this website").slice(0,70);panel.querySelector("header").after(website);
 root.append(panel,launch);document.body.appendChild(host);
 launch.onclick=()=>{panel.hidden=!panel.hidden;launch.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden)panel.querySelector("textarea").focus()};
 panel.querySelector("[data-close]").onclick=()=>{panel.hidden=true;launch.setAttribute("aria-expanded","false");launch.focus()};
 if(cfg.escalation){try{const u=new URL(cfg.escalation);if(u.origin===location.origin){const human=document.createElement("a");human.href=u.href;human.textContent="Contact a human";human.target="_blank";human.rel="noopener noreferrer";panel.appendChild(human)}}catch{}}
 const form=panel.querySelector("form"),status=panel.querySelector('[role="status"]'),field=panel.querySelector("textarea"),submit=form.querySelector("button");
 form.onsubmit=async e=>{e.preventDefault();const question=field.value.trim();if(!question||submit.disabled)return;submit.disabled=true;status.textContent="Checking approved FAQ…";try{let assertion;if(cfg.access==="host-member"){if(typeof window.diamondSupportGetAssertion!=="function"){status.textContent="Sign in to this website to use support. The owner must connect its account system.";return}assertion=await window.diamondSupportGetAssertion(id);if(typeof assertion!=="string"||!assertion){status.textContent="Please sign in to this website before using support.";return}}const result=await call({action:"ask",question,assertion});status.textContent=String(result.answer||"No approved answer available.").slice(0,700);field.value=""}catch{status.textContent="Support is unavailable or its quota has been reached. Contact the website owner."}finally{submit.disabled=false}};
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
