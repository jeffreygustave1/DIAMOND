/* ROYES Premium workspace. No provider secrets or entitlements are held in browser storage. */
window.DiamondRoyes=(()=>{
  const $=id=>document.getElementById(id);
  let membership={plan:"free",modes:["auto"]},signedIn=false,callbacks={},activeAssistant="diamond",timer=null;
  let pc=null,mic=null,sessionId="",callAttempt=0,callStarting=false;
  const statuses={queued:"Queued · waiting for a worker",running:"Preparing a code proposal",review:"Ready for your review",committing:"Committing approved changes",committed:"Committed",failed:"Failed",cancelled:"Cancelled"};
  const make=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node};
  const notice=text=>{$("royesNotice").textContent=text};
  const callStatus=text=>{$("royesCallStatus").textContent=text};
  async function api(path,body){
    const response=await fetch(path,body===undefined?{cache:"no-store"}:{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
    const result=await response.json();
    if(!response.ok)throw Error(result.error||"ROYES could not complete the request.");
    return result;
  }
  function init(actions){
    callbacks=actions;
    document.body.insertAdjacentHTML("beforeend",`<aside class="royes-panel" id="royesPanel" aria-label="DIAMOND Premium and ROYES" hidden>
    <header><div><div class="royes-kicker">DIAMOND Premium</div><h2>ROYES</h2><p>Pronounced Royce · your personal AI assistant</p></div><button type="button" id="royesClose" aria-label="Close ROYES">×</button></header>
    <div class="notice" id="royesPlan"></div>
    <ul><li>Free plan: Auto chat.</li><li>Premium: Intelligent, Creative, Fast, Precise and Think deeper.</li><li>ROYES: Personal conversations, authorized saved memories and reviewable coding tasks.</li></ul>
    <button class="primary" id="royesChat" type="button">Chat with ROYES</button><button id="royesDiamond" type="button">Return to DIAMOND</button><button id="royesAccount" type="button">Member account / Connect GitHub</button>
    <section><h3>Voice call</h3><p>Your microphone is shared only after you start a call and permit access. Voice requires a configured secure realtime service. Device, provider and usage limits may interrupt a call.</p>
    <button id="royesCall" type="button">Start call</button><button id="royesMute" type="button" disabled>Mute</button><button id="royesHangup" type="button" disabled>End call</button>
    <p id="royesCallStatus" role="status" aria-live="polite"></p><audio id="royesAudio" autoplay controls hidden></audio></section>
    <section><h3>Code tasks</h3><p>ROYES can prepare proposals through the configured worker while you continue chatting. Specify the repository, branch and files; review complete changes before committing. This workflow does not run code or tests.</p>
    <form id="royesTaskForm"><label>Repository (owner/name)<input id="royesRepo" maxlength="140" required placeholder="owner/repository"></label><label>Branch<input id="royesBranch" maxlength="240" required placeholder="main"></label><label>Change request<textarea id="royesGoal" rows="3" maxlength="2400" required></textarea></label><label>Selected file paths (one per line)<textarea id="royesPaths" rows="3" required placeholder="src/app.js"></textarea></label><button class="primary" type="submit" id="royesQueue">Queue code proposal</button></form>
    <button id="royesRefresh" type="button">Refresh tasks</button><p id="royesNotice" role="status" aria-live="polite"></p><div id="royesTasks"></div><div id="royesReview"></div></section>
    </aside>`);
    for(const id of ["royesOpen","royesTop"])$(id).addEventListener("click",open);
    $("royesClose").onclick=()=>{$("royesPanel").hidden=true;stopPolling()};
    $("royesChat").onclick=()=>{if(membership.royes){callbacks.selectAssistant("royes");$("royesPanel").hidden=true;stopPolling()}};
    $("royesDiamond").onclick=()=>{callbacks.selectAssistant("diamond");$("royesPanel").hidden=true;stopPolling()};
    $("royesAccount").onclick=()=>{$("royesPanel").hidden=true;stopPolling();callbacks.openAccount()};
    $("royesTaskForm").onsubmit=queue;
    $("royesRefresh").onclick=refresh;
    $("royesCall").onclick=startCall;
    $("royesMute").onclick=()=>{
      const tracks=mic?.getAudioTracks()||[];if(!tracks.length)return;
      const enabled=!tracks[0].enabled;for(const track of tracks)track.enabled=enabled;
      $("royesMute").textContent=enabled?"Mute":"Unmute";
    };
    $("royesHangup").onclick=()=>hangup("Call ended.");
    window.addEventListener("pagehide",()=>{void hangup("Call ended.")});
    document.addEventListener("visibilitychange",()=>{if(document.hidden)stopPolling();else if(!$("royesPanel").hidden&&membership.plan==="premium")void refresh()});
    update(membership,signedIn);
  }
  function setActive(value){activeAssistant=value;if($("royesChat"))$("royesChat").textContent=value==="royes"?"New ROYES conversation":"Chat with ROYES"}
  function update(value,auth){
    membership=value||{plan:"free",modes:["auto"]};signedIn=!!auth;
    if(!$("royesPanel"))return;
    const premium=membership.plan==="premium";
    $("royesPlan").textContent=premium?"Your DIAMOND Premium membership is active.":membership.status==="unavailable"?"Membership verification is temporarily unavailable. Auto chat works without Premium.":"Auto chat is free. Premium subscriptions are not open for purchase yet.";
    $("royesChat").disabled=!membership.royes;
    $("royesQueue").disabled=!premium||!membership.codingWorker;
    $("royesRefresh").disabled=!premium;
    $("royesCall").disabled=!membership.voice||!!pc||callStarting;
    if(!membership.voice){if(pc||mic)void hangup("Voice access is unavailable.");else callStatus("Secure voice provider not configured or membership required.")}
    else if(!pc&&!callStarting)callStatus("Ready to start a voice call.");
    for(const button of document.querySelectorAll("#modeMenu [data-premium]")){
      const unlocked=membership.modes?.includes(button.dataset.mode);
      button.dataset.locked=String(!unlocked);button.title=unlocked?"Premium mode":"Requires DIAMOND Premium";
    }
    if(!premium){stopPolling();$("royesTasks").replaceChildren();$("royesReview").replaceChildren()}
    if(!premium)notice(signedIn?"Premium subscriptions are not open for purchase yet.":"Sign in to a member account to access Premium features when available.");
    else if(!membership.codingWorker)notice("The durable coding worker is not configured yet. Existing account coding tools remain available.");
  }
  function open(){
    if(!$("royesPanel"))return;
    $("royesPanel").hidden=false;
    $("royesClose").focus();
    if(membership.plan==="premium")void refresh();
  }
  function stopPolling(){clearTimeout(timer);timer=null}
  async function refresh(){
    stopPolling();if(membership.plan!=="premium")return;
    try{
      const result=await api("/api/royes/tasks");
      if(membership.plan!=="premium")return;
      const rows=$("royesTasks");rows.replaceChildren();
      const tasks=Array.isArray(result.tasks)?result.tasks:[];
      for(const task of tasks){
        const row=make("div");row.className="task-row";
        row.append(make("strong",task.repo+" · "+task.branch),make("p",task.goal),make("p",statuses[task.status]||task.status));
        if(task.error)row.append(make("p",task.error));
        if(task.status==="review"){
          const review=make("button","Review proposed changes");review.onclick=()=>void reviewTask(task.id);row.append(review);
        }
        if(["queued","running","review"].includes(task.status)){
          const cancel=make("button","Cancel");cancel.onclick=()=>void changeTask({action:"cancel",id:task.id});row.append(cancel);
        }
        if(task.commit_url&&task.status==="committed"){
          try{const url=new URL(task.commit_url);if(url.origin==="https://github.com"){const link=make("a","Open commit");link.href=url.href;link.target="_blank";link.rel="noopener noreferrer";row.append(link)}}catch{}
        }
        rows.append(row);
      }
      if(!tasks.length)rows.append(make("p","No code tasks yet."));
      if(result.workerConfigured)notice("Worker configured. Queued tasks wait for the worker to claim them.");else notice("Worker not configured. Existing account coding tools remain available.");
      if(tasks.some(task=>["queued","running","committing"].includes(task.status))&&!document.hidden&&!$("royesPanel").hidden)timer=setTimeout(refresh,45000);
    }catch(error){notice(error.message)}
  }
  async function queue(event){
    event.preventDefault();
    if(!membership.codingWorker)return;
    const button=$("royesQueue");button.disabled=true;
    try{
      await api("/api/royes/tasks",{action:"queue",repo:$("royesRepo").value,branch:$("royesBranch").value,goal:$("royesGoal").value,paths:$("royesPaths").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)});
      $("royesGoal").value="";$("royesPaths").value="";
      await refresh();
    }catch(error){notice(error.message)}
    finally{button.disabled=!membership.codingWorker}
  }
  async function changeTask(body){
    try{await api("/api/royes/tasks",body);$("royesReview").replaceChildren();await refresh()}
    catch(error){notice(error.message);await refresh()}
  }
  async function reviewTask(id){
    try{
      const result=await api("/api/royes/tasks?id="+encodeURIComponent(id)),proposal=result.proposal,review=$("royesReview");
      review.replaceChildren();
      if(!proposal){review.append(make("p","The proposal is missing or expired. Cancel this task and queue a new one."));return}
      review.append(make("h3","Review every selected change"),make("strong",proposal.summary),make("p",proposal.repo+" · "+proposal.branch),make("p","Base commit: "+proposal.baseSha),make("p",proposal.commitMessage));
      for(const file of proposal.files||[]){
        review.append(make("h4",file.action.toUpperCase()+" · "+file.path));
        if(file.action!=="create"){const detail=make("details");detail.append(make("summary","Current content"),make("pre",file.before||""));review.append(detail)}
        if(file.action!=="delete"){const detail=make("details");detail.open=true;detail.append(make("summary","Proposed content"),make("pre",file.content||""));review.append(detail)}
      }
      const approve=make("button","Approve reviewed changes and commit");approve.className="primary";
      approve.onclick=()=>{if(!confirm("Commit these exact reviewed changes to "+proposal.repo+" ("+proposal.branch+")? ROYES has not run code or tests."))return;approve.disabled=true;void changeTask({action:"approve",id,proposalId:proposal.proposalId,approved:true})};
      review.append(approve);review.scrollIntoView({block:"nearest"});
    }catch(error){notice(error.message)}
  }
  async function waitIce(peer){
    if(peer.iceGatheringState==="complete")return;
    await new Promise((resolve,reject)=>{
      const done=()=>{if(peer.iceGatheringState==="complete"){cleanup();resolve()}};
      const timeout=setTimeout(()=>{cleanup();reject(Error("The call could not establish a network route."))},12000);
      function cleanup(){clearTimeout(timeout);peer.removeEventListener("icegatheringstatechange",done)}
      peer.addEventListener("icegatheringstatechange",done);done();
    });
  }
  async function startCall(){
    if(!membership.voice||pc||callStarting)return;
    if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){callStatus("This browser does not support secure WebRTC calls.");return}
    callStarting=true;const attempt=++callAttempt;
    $("royesCall").disabled=true;$("royesHangup").disabled=false;callStatus("Requesting microphone permission…");
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      if(attempt!==callAttempt){stream.getTracks().forEach(track=>track.stop());return}
      mic=stream;const peer=new RTCPeerConnection();pc=peer;
      stream.getAudioTracks().forEach(track=>peer.addTrack(track,stream));
      peer.ontrack=event=>{$("royesAudio").srcObject=event.streams[0]||new MediaStream([event.track]);$("royesAudio").hidden=false};
      peer.onconnectionstatechange=()=>{
        if(peer!==pc)return;
        if(peer.connectionState==="connected"){callStatus("ROYES voice connected.");$("royesTop").textContent="ROYES · Call";$("royesOpen").setAttribute("aria-label","Open ROYES, call connected")}
        else if(["failed","closed"].includes(peer.connectionState))void hangup("Call disconnected.");
        else if(peer.connectionState==="disconnected")callStatus("Connection interrupted. End the call and reconnect if needed.");
      };
      callStatus("Connecting secure voice…");
      await peer.setLocalDescription(await peer.createOffer());await waitIce(peer);
      const call=await api("/api/royes/call",{action:"start",offer:{type:peer.localDescription.type,sdp:peer.localDescription.sdp}});
      if(attempt!==callAttempt){void api("/api/royes/call",{action:"close",sessionId:call.sessionId}).catch(()=>{});return}
      sessionId=call.sessionId;await peer.setRemoteDescription(call.answer);
      $("royesMute").disabled=false;$("royesHangup").disabled=false;
    }catch(error){if(attempt===callAttempt)await hangup(error.message||"Call could not start.")}
    finally{if(attempt===callAttempt)callStarting=false}
  }
  async function hangup(message){
    callAttempt++;callStarting=false;
    const savedSession=sessionId;sessionId="";
    if(pc){pc.onconnectionstatechange=null;pc.close();pc=null}
    if(mic){mic.getTracks().forEach(track=>track.stop());mic=null}
    if(!$("royesPanel"))return;
    $("royesAudio").srcObject=null;$("royesAudio").hidden=true;$("royesMute").disabled=true;$("royesMute").textContent="Mute";$("royesHangup").disabled=true;
    $("royesCall").disabled=!membership.voice;$("royesTop").textContent="ROYES";$("royesOpen").removeAttribute("aria-label");callStatus(message);
    if(savedSession)try{await fetch("/api/royes/call",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"close",sessionId:savedSession}),keepalive:true})}catch{}
  }
  return {init,open,update,setActive};
})();
