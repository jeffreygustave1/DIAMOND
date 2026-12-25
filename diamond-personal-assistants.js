/* Dedicated DiamondChat assistant panels. The server—not these controls—authorizes Royce. */
(function(root){
"use strict";
const labels={support:{title:"Diamond Support",emoji:"",intro:"How can I help with your DIAMOND account or apps?",note:"AI-powered support · This conversation is not saved."},royce:{title:"Royce",emoji:"🦉",intro:"Hi! What would you like to work on today?",note:"Premium personal assistant · Your last 20 messages are saved to your account."}};
const help={
  signin:"If you already have a DIAMOND ID, open the bottom-left account menu and choose Continue with DIAMOND. Use your full DIAMOND ID and complete verification through DIAMONDCLOUD.",
  verify:"Open DIAMONDCLOUD and check your security messages or Mail. If you no longer have access to your trusted device, use the account recovery options there. Never share your six-digit code in this chat.",
  profile:"Open the bottom-left account button to change your profile picture or display name. The original DiamondChat logo at the top is independent of your profile."
};
function mount({dialog,supportButton,royceButton,isPremium,getMemberKey,onOpen=()=>{}}){
  if(!dialog||!supportButton||!royceButton)return null;
  const $=id=>dialog.querySelector("#"+id),form=$("diamondPersonaForm"),input=$("diamondPersonaInput"),submit=$("diamondPersonaSend"),transcript=$("diamondPersonaTranscript"),status=$("diamondPersonaStatus"),shortcuts=$("diamondPersonaShortcuts");
  let active="",key="",epoch=0,controller=null,busy=false,allow=false,threads={support:[],royce:[]};
  const eligible=()=>isPremium()===true;
  function abort(){epoch++;controller?.abort();controller=null;busy=false;input.disabled=false;submit.disabled=false}
  function render(pending=""){
    transcript.replaceChildren();
    const doc=dialog.ownerDocument,config=labels[active];
    function bubble(role,content){const row=doc.createElement("div");row.className="diamond-persona-message "+role;const name=doc.createElement("strong");name.textContent=role==="user"?"You":config.title;const body=doc.createElement("div");body.textContent=content;row.append(name,body);transcript.append(row)}
    if(!threads[active]?.length)bubble("assistant",config.intro);
    for(const item of threads[active]||[])bubble(item.role,item.content);
    if(pending)bubble("user",pending);
    transcript.scrollTop=transcript.scrollHeight;
  }
  function close(){abort();active="";input.value="";status.textContent="";transcript.replaceChildren();if(dialog.open)dialog.close()}
  function sync(){
    const next=String(getMemberKey()||""),premium=eligible();
    if(next!==key){close();threads={support:[],royce:[]};key=next;}
    if(allow&&!premium){threads.royce=[];if(active==="royce")close();}
    allow=premium;royceButton.hidden=!premium;royceButton.disabled=!premium;
  }
  async function open(assistant){
    sync();if(assistant==="royce"&&!eligible())return;
    abort();active=assistant;const config=labels[active];input.value="";status.textContent="";
    $("diamondPersonaTitle").textContent=config.title;const icon=$("diamondPersonaIcon");icon.replaceChildren();if(assistant==="support"){const gem=dialog.ownerDocument.createElement("img");gem.src="/diamondchat-original.gif";gem.alt="";gem.draggable=false;gem.className="diamond-support-modal-gem";icon.appendChild(gem)}else{icon.textContent=config.emoji}$("diamondPersonaNote").textContent=config.note;
    dialog.setAttribute("data-assistant",assistant);shortcuts.hidden=assistant!=="support";
    if(assistant==="royce")threads.royce=[];
    render();onOpen();if(!dialog.open)dialog.showModal();
    if(assistant!=="royce")return;
    const turn=epoch;controller=new AbortController();busy=true;input.disabled=true;submit.disabled=true;status.textContent="Loading your private conversation…";
    try{
      const response=await root.fetch("/api/assistant-persona?assistant=royce",{cache:"no-store",signal:controller.signal});
      const data=await response.json();if(!response.ok)throw Error(data.error||"Royce could not load.");
      if(epoch!==turn||active!=="royce"||!eligible())return;
      threads.royce=Array.isArray(data.messages)?data.messages:[];render();status.textContent="";
    }catch(error){if(epoch===turn){status.textContent=error.message||"Royce could not load. Reopen to retry.";}}
    finally{if(epoch===turn){controller=null;busy=false;input.disabled=false;submit.disabled=false;}}
  }
  form.addEventListener("submit",async event=>{
    event.preventDefault();if(busy||!active)return;if(active==="royce"&&!eligible()){sync();return;}
    const message=input.value.trim();if(!message)return;
    const assistant=active,turn=++epoch,history=threads[assistant];busy=true;input.disabled=true;submit.disabled=true;controller=new AbortController();status.textContent=labels[assistant].title+" is thinking…";render(message);
    try{
      const response=await root.fetch("/api/assistant-persona",{method:"POST",headers:{"content-type":"application/json"},signal:controller.signal,body:JSON.stringify({assistant,message,...(assistant==="support"?{history:history.slice(-6)}:{})})});
      const data=await response.json();if(!response.ok)throw Error(data.error||"The assistant is unavailable.");
      if(epoch!==turn||active!==assistant||assistant==="royce"&&!eligible())return;
      threads[assistant]=Array.isArray(data.messages)?data.messages:[...history,{role:"user",content:message},{role:"assistant",content:data.answer}];input.value="";render();status.textContent="";
    }catch(error){if(epoch===turn){render();status.textContent=error.message||"Message could not be sent. Try again.";}}
    finally{if(epoch===turn){busy=false;controller=null;input.disabled=false;submit.disabled=false;}}
  });
  shortcuts.addEventListener("click",event=>{
    const button=event.target.closest("[data-diamond-help]");if(!button||active!=="support"||busy)return;
    const key=button.dataset.diamondHelp;if(!help[key])return;
    threads.support=[...threads.support,{role:"user",content:button.textContent},{role:"assistant",content:help[key]}].slice(-20);render();
  });
  supportButton.addEventListener("click",()=>open("support"));royceButton.addEventListener("click",()=>open("royce"));
  $("diamondPersonaClose").addEventListener("click",close);
  dialog.addEventListener("cancel",event=>{event.preventDefault();close()});
  dialog.addEventListener("close",()=>{if(!dialog.open&&active)close()});
  sync();return Object.freeze({sync,close});
}
root.DiamondPersonaPanel=Object.freeze({mount});
})(globalThis);
