/* ROYCE Premium workspace. No provider secrets or entitlements are held in browser storage. */
window.DiamondRoyes=(()=>{
  const $=id=>document.getElementById(id);
  let membership={plan:"free",modes:["auto"]},signedIn=false,callbacks={},activeAssistant="diamond",timer=null;
  const defaults={character:"royce",hat:"none",glasses:"aviator",earrings:"stud",voicePreference:"default",assistantName:"ROYCE",pronouns:"he/him",overlayX:.92,overlayY:.82,overlayMinimized:false};
  let profile={...defaults},voiceStatus={defaultAvailable:false,personalAvailable:false,enrollmentAvailable:false},profileGeneration=0,verifiedProfile=false;
  let pc=null,mic=null,sessionId="",callAttempt=0,callStarting=false,floatWorkspace=null,lastCallStatus="",prefChain=Promise.resolve();
  const statuses={queued:"Queued · waiting for a worker",running:"Preparing a code proposal",review:"Ready for your review",committing:"Committing approved changes",committed:"Committed",failed:"Failed",cancelled:"Cancelled"};
  const make=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node};
  const hasRoyes=()=>signedIn&&membership.plan==="premium"&&membership.royes===true;
  const notice=text=>{if($("royesNotice"))$("royesNotice").textContent=text};
  const callStatus=text=>{lastCallStatus=text;if($("royesCallStatus"))$("royesCallStatus").textContent=text;syncFloat()};
  async function api(path,body){
    const response=await fetch(path,body===undefined?{cache:"no-store"}:{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
    const result=await response.json();
    if(!response.ok)throw Error(result.error||"The Premium assistant could not complete the request.");
    return result;
  }
  function init(actions){
    callbacks=actions;
    // Free/guest workspaces get only generic Premium information, not a mounted private assistant.
    document.body.insertAdjacentHTML("beforeend",`<aside class="royes-panel" id="diamondPremiumInfo" aria-label="DIAMOND Premium" hidden>
      <header><div><div class="royes-kicker">DIAMOND</div><h2>Premium</h2></div><button type="button" id="diamondPremiumClose" aria-label="Close Premium information">×</button></header>
      <div class="notice" id="diamondPremiumMessage" role="status"></div><p>Auto is free. Additional response modes require an active Premium membership.</p>
      <button id="diamondPremiumSignIn" type="button">Member account</button><button id="diamondPremiumSandbox" type="button" hidden>Open sandbox checkout (no real payment)</button>
    </aside>`);
    $("diamondPremiumClose").onclick=()=>{$("diamondPremiumInfo").hidden=true};
    $("diamondPremiumSignIn").onclick=()=>{$("diamondPremiumInfo").hidden=true;callbacks.openAccount()};
    $("diamondPremiumSandbox").onclick=async()=>{if(!signedIn||!membership.checkoutAvailable)return;const button=$("diamondPremiumSandbox");button.disabled=true;try{const result=await api("/api/premium/checkout",{});const url=new URL(result.url);if(result.sandbox!==true||url.origin!=="https://checkout.stripe.com")throw Error("Invalid sandbox checkout response.");location.assign(url.href)}catch(error){$("diamondPremiumMessage").textContent=error.message}finally{button.disabled=false}};
    window.addEventListener("pagehide",()=>{if($("royesPanel")||pc||mic)void hangup("Call ended.")});
    document.addEventListener("visibilitychange",()=>{if(document.hidden)stopPolling();else if($("royesPanel")&&!$("royesPanel").hidden&&hasRoyes())void refresh()});
    update(membership,signedIn);
  }
  function mountRoyes(){
    if(!hasRoyes()||$("royesPanel"))return;
    window.RoyesAvatarVisual?.setCharacter?.("royce");
    const library=$("library");if(!library?.parentElement)return;
    const entry=document.createElement("button");entry.id="royesOpen";entry.type="button";entry.className="royes-entry";
    entry.innerHTML='<span id="royesStageIcon" class="royes-entry-icon" aria-hidden="true">R</span><span id="royesSidebarName">ROYCE</span><span class="premium-badge">Premium</span>';
    library.parentElement.insertBefore(entry,library.nextSibling);
    const settings=$("topSettings");
    if(settings?.parentElement){const top=document.createElement("button");top.id="royesTop";top.type="button";top.textContent="ROYCE";settings.parentElement.insertBefore(top,settings);}
    document.body.insertAdjacentHTML("beforeend",`<aside class="royes-panel" id="royesPanel" aria-label="DIAMOND Premium and ROYCE" hidden>
    <header><div><div class="royes-kicker">DIAMOND Premium</div><h2 id="royesPanelTitle">ROYCE</h2><p id="royesIdentityLabel">Pronounced Royce · he/him · your personal AI assistant</p></div><button type="button" id="royesClose" class="royes-diamond-close" aria-label="Close ROYCE workspace"><img src="https://diamondcloud.pages.dev/diamond.gif" width="36" height="36" alt="" aria-hidden="true"></button></header>
    <div id="royesAvatar"></div><div class="notice" id="royesPlan"></div><p>Private 3D preview: seated full scene and virtual activities. Try “cook noodles”, “cook carrot”, “boil eggs”, “do artwork”, or “cancel” in ROYCE chat. If unavailable, the original approved portrait stays visible. Facial blinking/lip-sync and detachable accessories are not supported by this fused 3D model yet.</p>
    <ul><li>Free plan: Auto chat.</li><li>Premium: Intelligent, Creative, Fast, Precise and Think deeper.</li><li>Premium assistants: Personal conversations, authorized saved memories and reviewable coding tasks.</li></ul>
    <button class="primary" id="royesChat" type="button">Chat with your assistant</button><button id="royesDiamond" type="button">Open DIAMOND</button><button id="royesAccount" type="button">Member account / Connect GitHub</button>
    <section><h3>Choose your Premium assistant</h3><p>Choose either character. Each keeps its own name, pronouns, appearance and voice preference.</p><label>Character<select id="royesCharacter"><option value="royce">ROYCE · Male · pronounced Royce</option><option value="royes">ROYES · Female · pronounced Royes</option></select></label><p id="royesCharacterStatus" role="status" aria-live="polite"></p><h3>Customize your assistant</h3><form id="royesNameForm"><label>Assistant name<input id="royesNameInput" maxlength="32" required value="ROYCE"></label><label>Pronouns<select id="royesPronouns"><option value="he/him" selected>He/him</option><option value="she/her">She/her</option><option value="they/them">They/them</option></select></label><button type="submit">Save name and pronouns</button></form><form id="royesAvatarForm"><label>Hat<select id="royesHat"><option value="none">None</option><option value="cowboy">Cowboy</option><option value="fedora">Fedora</option><option value="cap">Cap</option></select></label><label>Glasses<select id="royesGlasses"><option value="aviator">Aviator</option><option value="none">None</option><option value="round">Round</option><option value="square">Square</option></select></label><label>Earrings<select id="royesEarrings"><option value="stud">Studs</option><option value="none">None</option><option value="hoop">Hoops</option><option value="gold">Gold</option></select></label><button id="royesSaveAvatar" type="submit">Save appearance</button></form><form id="royesCommandForm"><label>Talk to your assistant about appearance<input id="royesCommand" maxlength="150" placeholder="ROYCE wear a cowboy hat"></label><button id="royesSaveCommand" type="submit">Apply command</button></form><p id="royesProfileStatus" role="status" aria-live="polite"></p><label>Voice<select id="royesVoice"><option value="default">Selected character default voice (requires verified consent)</option><option value="personal">My consented voice</option></select></label><button id="royesEnrollVoice" type="button">Enroll my own voice</button><p id="royesVoiceStatus" role="status" aria-live="polite"></p></section><section><h3>Voice call</h3><p>Your microphone is shared only after you start a call and permit access. Voice requires a configured secure realtime service. Device, provider and usage limits may interrupt a call.</p>
    <button id="royesCall" type="button">Start call</button><button id="royesMute" type="button" disabled>Mute</button><button id="royesSpeaker" type="button" disabled>Speaker / output</button><button id="royesKeypad" type="button" disabled title="Requires a telephony gateway; web calls do not send DTMF">Keypad</button><button id="royesVideo" type="button" disabled title="Video calling provider is not configured">Video</button><button id="royesHangup" type="button" disabled>End call</button>
    <p>Phone keypad and video are unavailable in this staged web-call interface. Speaker selection is supported only by compatible browsers.</p><p id="royesCallStatus" role="status" aria-live="polite"></p><audio id="royesAudio" autoplay controls hidden></audio></section>
    <section><h3>Code tasks</h3><p>Your assistant can prepare proposals through the configured worker while you continue chatting. Specify the repository, branch and files; review complete changes before committing. Only a trusted sandbox can verify a proposal; commit stays locked until its tests pass.</p>
    <form id="royesTaskForm"><label>Repository (owner/name)<input id="royesRepo" maxlength="140" required placeholder="owner/repository"></label><label>Branch<input id="royesBranch" maxlength="240" required placeholder="main"></label><label>Change request<textarea id="royesGoal" rows="3" maxlength="2400" required></textarea></label><label>Selected file paths (one per line)<textarea id="royesPaths" rows="3" required placeholder="src/app.js"></textarea></label><button class="primary" type="submit" id="royesQueue">Queue code proposal</button></form>
    <button id="royesRefresh" type="button">Refresh tasks</button><p id="royesNotice" role="status" aria-live="polite"></p><div id="royesTasks"></div><div id="royesReview"></div></section>
    </aside>`);
    DiamondRoyesAvatar.mount($("royesAvatar"));
    if(window.RoyesFloat)floatWorkspace=window.RoyesFloat.mount({isEntitled:hasRoyes,mountAvatar:target=>DiamondRoyesAvatar.addTarget(target),removeAvatar:target=>DiamondRoyesAvatar.removeTarget(target),save:savePreferences,actions:{start:()=>void startCall(),speaker:()=>$("royesSpeaker")?.click(),mute:()=>$("royesMute")?.click(),end:()=>void hangup("Call ended."),workspace:open}});
    const sidebarAvatar=$("royesStageIcon");if(sidebarAvatar&&window.RoyesAvatarVisual){window.RoyesAvatarVisual.mount(sidebarAvatar);window.RoyesAvatarVisual.render(sidebarAvatar,"idle",0,defaults)}
    for(const id of ["royesOpen","royesTop"])$(id)?.addEventListener("click",open);
    $("royesClose").onclick=()=>{$("royesPanel").hidden=true;stopPolling()};
    $("royesChat").onclick=()=>{if(membership.royes){callbacks.selectAssistant("royes");$("royesPanel").hidden=true;stopPolling()}};
    $("royesDiamond").onclick=()=>{callbacks.selectAssistant("diamond");$("royesPanel").hidden=true;stopPolling()};
    $("royesAccount").onclick=()=>{$("royesPanel").hidden=true;stopPolling();callbacks.openAccount()};
    $("royesTaskForm").onsubmit=queue;
    $("royesCharacter").onchange=()=>{void changeCharacter($("royesCharacter").value)};
    $("royesNameForm").onsubmit=event=>{event.preventDefault();void savePreferences({assistantName:$("royesNameInput").value,pronouns:$("royesPronouns").value})};
    $("royesAvatarForm").onsubmit=event=>{event.preventDefault();void saveAppearance({accessories:{hat:$("royesHat").value,glasses:$("royesGlasses").value,earrings:$("royesEarrings").value}})};
    $("royesCommandForm").onsubmit=event=>{event.preventDefault();void saveAppearance({action:"command",command:$("royesCommand").value})};
    $("royesVoice").onchange=async()=>{try{const result=await api("/api/royes/profile",{action:"voice",character:profile.character,voicePreference:$("royesVoice").value});applyProfile(result.profile);$("royesVoiceStatus").textContent="Voice preference saved for your account."}catch(error){$("royesVoice").value=profile.voicePreference;$("royesVoiceStatus").textContent=error.message}};
    $("royesEnrollVoice").onclick=async()=>{if(!voiceStatus.enrollmentAvailable||!confirm("Start secure enrollment of your own voice? Only submit your own voice with informed consent."))return;try{const result=await api("/api/royes/profile",{action:"enroll_voice",confirmConsent:true});const url=new URL(result.url);if(url.protocol!=="https:")throw Error("Invalid enrollment link.");window.open(url.href,"_blank","noopener,noreferrer");$("royesVoiceStatus").textContent="Finish consent and recording with the secure provider, then reopen ROYCE to check verification."}catch(error){$("royesVoiceStatus").textContent=error.message}};
    $("royesSpeaker").onclick=async()=>{try{const device=await navigator.mediaDevices.selectAudioOutput();await $("royesAudio").setSinkId(device.deviceId);callStatus("Call audio output selected.")}catch(error){callStatus(error.message||"Audio output could not be selected.")}};
    $("royesRefresh").onclick=refresh;
    $("royesCall").onclick=startCall;
    $("royesMute").onclick=()=>{
      const tracks=mic?.getAudioTracks()||[];if(!tracks.length)return;
      const enabled=!tracks[0].enabled;for(const track of tracks)track.enabled=enabled;
      $("royesMute").textContent=enabled?"Mute":"Unmute";DiamondRoyesAvatar.setMute(!enabled);syncFloat();
    };
    $("royesHangup").onclick=()=>hangup("Call ended.");
  }
  function unmountRoyes(){
    stopPolling();if($("royesPanel")||pc||mic)void hangup("Premium access is unavailable.");if(floatWorkspace){floatWorkspace.destroy();floatWorkspace=null}
    for(const id of ["royesStageIcon","royesAvatar"]){const target=$(id);if(target&&window.RoyesAvatarVisual)window.RoyesAvatarVisual.destroy(target)}
    for(const id of ["royesPanel","royesOpen","royesTop"])$(id)?.remove();
  }
  function setActive(value){activeAssistant=value;if($("royesChat"))$("royesChat").textContent=value==="royes"?"New "+profile.assistantName+" conversation":"Chat with "+profile.assistantName;syncFloat()}
  function update(value,auth){
    membership=value||{plan:"free",modes:["auto"]};signedIn=!!auth;profileGeneration++;verifiedProfile=false;callbacks.wakeChanged?.();profile={...defaults};voiceStatus={defaultAvailable:false,personalAvailable:false,enrollmentAvailable:false};
    if(!$("diamondPremiumInfo"))return;
    window.RoyesAvatarVisual?.setEntitled?.(hasRoyes());
    const premium=membership.plan==="premium";
    $("diamondPremiumMessage").textContent=premium?"Your DIAMOND Premium membership is active.":membership.status==="unavailable"?"Membership verification is temporarily unavailable. Auto chat remains free.":(membership.checkoutAvailable?"Sandbox checkout only. No live payment is available.":"Auto chat is free. Premium subscriptions are not open for purchase yet.");
    $("diamondPremiumSandbox").hidden=!(signedIn&&membership.checkoutAvailable&&!premium);
    for(const button of document.querySelectorAll("#modeMenu [data-premium]")){
      const unlocked=membership.modes?.includes(button.dataset.mode);
      button.dataset.locked=String(!unlocked);button.title=unlocked?"Premium mode":"Requires DIAMOND Premium";
    }
    if(!hasRoyes()){unmountRoyes();return}
    mountRoyes();if(!$("royesPanel"))return;
    $("diamondPremiumInfo").hidden=true;applyProfile(profile);
    $("royesPlan").textContent="Your DIAMOND Premium membership is active.";
    $("royesChat").disabled=false;$("royesQueue").disabled=!membership.codingWorker;$("royesRefresh").disabled=false;
    $("royesCall").disabled=!callReady()||!!pc||callStarting;
    $("royesVoice").disabled=!membership.voice;$("royesEnrollVoice").disabled=!voiceStatus.enrollmentAvailable;
    void refreshProfile();
    if(!membership.voice){if(pc||mic)void hangup("Voice access is unavailable.");else callStatus("Secure voice provider not configured or membership required.")}
    else if(!pc&&!callStarting)callStatus(callReady()?"Ready to start a voice call.":"A verified default or personal voice profile is required.");
    if(!membership.codingWorker)notice("The durable coding worker is not configured yet. Existing account coding tools remain available.");
  }
  function open(){
    if(!hasRoyes()){if($("diamondPremiumInfo")){$("diamondPremiumInfo").hidden=false;$("diamondPremiumClose").focus()}return;}
    mountRoyes();if(!$("royesPanel"))return;
    $("royesPanel").hidden=false;$("royesClose").focus();void refresh();void refreshProfile();
  }
  function hasVerifiedPremiumWakeAccess(){return signedIn&&membership.plan==="premium"}
  function verifiedWakeProfile(){if(!hasRoyes()||!verifiedProfile)return null;const name=profile.assistantName;const aliases=["ROYCE","ROYES"];return {character:profile.character,pronunciation:profile.character==="royes"?"Royes":"Royce",name,aliases}}
  function callReady(){return hasRoyes()&&membership.voice&&(profile.voicePreference==="personal"?voiceStatus.personalAvailable:voiceStatus.defaultAvailable)}
  function syncFloat(withProfile=false){if(!floatWorkspace)return;const tracks=mic?.getAudioTracks()||[];floatWorkspace.update({active:activeAssistant==="royes",name:profile.assistantName,callActive:!!pc||callStarting,callReady:callReady(),speakerReady:!!pc&&typeof navigator.mediaDevices?.selectAudioOutput==="function"&&typeof $("royesAudio")?.setSinkId==="function",muteReady:tracks.length>0&&!!pc,muted:tracks.length>0&&!tracks[0].enabled,callStatus:lastCallStatus,...(withProfile?{profile}:{})})}
  function savePreferences(patch){if(!hasRoyes()||!$("royesPanel"))return Promise.resolve();const generation=profileGeneration,character=profile.character;prefChain=prefChain.catch(()=>{}).then(async()=>{if(!hasRoyes()||generation!==profileGeneration)return;try{const result=await api("/api/royes/profile",{action:"preferences",character,preferences:patch});if(generation!==profileGeneration||!hasRoyes())return;applyProfile(result.profile);if($("royesProfileStatus"))$("royesProfileStatus").textContent="Preferences saved for your account."}catch(error){if($("royesProfileStatus"))$("royesProfileStatus").textContent=error.message;}});return prefChain}
  function applyProfile(value,allowSwitch=false){if(!value||!hasRoyes()||!$("royesPanel")||!["royce","royes"].includes(value.character||"royce"))return;if(!allowSwitch&&value.character&&value.character!==profile.character)return;profile={...defaults,...value};$("royesCharacter").value=profile.character;window.RoyesAvatarVisual?.setCharacter?.(profile.character);$("royesPanelTitle").textContent=profile.assistantName;$("royesIdentityLabel").textContent=(profile.assistantName===(profile.character==="royes"?"ROYES":"ROYCE")?(profile.character==="royes"?"Pronounced Royes · ":"Pronounced Royce · "):"")+profile.pronouns+" · your personal AI assistant";$("royesNameInput").value=profile.assistantName;$("royesCommand").placeholder=profile.assistantName+" wear a cowboy hat";$("royesPronouns").value=profile.pronouns;$("royesSidebarName").textContent=profile.assistantName;if($("royesTop")&&!pc)$("royesTop").textContent=profile.assistantName;setActive(activeAssistant);callbacks.profileChanged?.();callbacks.wakeChanged?.();$("royesHat").value=profile.hat;$("royesGlasses").value=profile.glasses;$("royesEarrings").value=profile.earrings;$("royesVoice").value=profile.voicePreference;DiamondRoyesAvatar.setAccessories(profile);if($("royesStageIcon")&&window.RoyesAvatarVisual)window.RoyesAvatarVisual.render($("royesStageIcon"),"idle",0,profile);$("royesCall").disabled=!callReady()||!!pc||callStarting;syncFloat(true)}
  async function changeCharacter(character){
    if(!hasRoyes()||!["royce","royes"].includes(character)||!$("royesPanel"))return;
    const picker=$("royesCharacter"),status=$("royesCharacterStatus");if(pc||callStarting){picker.value=profile.character;status.textContent="End the current call before switching characters.";return}
    if(character===profile.character||picker.disabled)return;
    picker.disabled=true;await prefChain.catch(()=>{});if(!hasRoyes()||!$("royesPanel"))return;
    const generation=++profileGeneration;verifiedProfile=false;callbacks.wakeChanged?.();status.textContent="Switching your assistant…";
    try{
      const result=await api("/api/royes/profile",{action:"character",character});
      if(generation!==profileGeneration||!hasRoyes())return;
      voiceStatus=result.voice||{};verifiedProfile=true;applyProfile(result.profile,true);callbacks.characterChanged?.(profile.character);status.textContent="Your selected character is saved.";
      await refreshProfile();
    }catch(error){if(generation===profileGeneration&&hasRoyes()){picker.value=profile.character;status.textContent=error.message;void refreshProfile()}}
    finally{if(generation===profileGeneration&&hasRoyes())picker.disabled=false}
  }
  async function refreshProfile(){if(!hasRoyes()||!$("royesPanel"))return;const generation=profileGeneration;try{const result=await api("/api/royes/profile");if(!hasRoyes()||!$("royesPanel")||profileGeneration!==generation)return;if((pc||callStarting)&&result.profile?.character&&result.profile.character!==profile.character)await hangup("Selected character changed; start a new call.");verifiedProfile=true;voiceStatus=result.voice||{};applyProfile(result.profile,true);if(pc&&!callReady())void hangup("The selected voice profile is no longer verified.");$("royesEnrollVoice").disabled=!voiceStatus.enrollmentAvailable;$("royesVoice").disabled=!membership.voice;$("royesVoiceStatus").textContent=voiceStatus.personalAvailable?"Your consented personal voice is verified.":voiceStatus.defaultAvailable?"The selected character’s consented default voice is available.":"The default founder voice and personal enrollment require a verified provider.";}catch(error){verifiedProfile=false;callbacks.wakeChanged?.();if($("royesProfileStatus"))$("royesProfileStatus").textContent=error.message}}
  async function saveAppearance(body){if(!hasRoyes()||!$("royesPanel"))return;const generation=profileGeneration;try{const result=await api("/api/royes/profile",{...body,character:profile.character});if(profileGeneration!==generation)return;applyProfile(result.profile);$("royesProfileStatus").textContent="Appearance saved for your account.";$("royesCommand").value=""}catch(error){if($("royesProfileStatus"))$("royesProfileStatus").textContent=error.message}}
  function stopPolling(){clearTimeout(timer);timer=null}
  async function refresh(){
    stopPolling();if(!hasRoyes()||!$("royesPanel"))return;
    try{
      const result=await api("/api/royes/tasks");
      if(!hasRoyes()||!$("royesPanel"))return;
      const rows=$("royesTasks");rows.replaceChildren();
      const tasks=Array.isArray(result.tasks)?result.tasks:[];
      for(const task of tasks){
        const row=make("div");row.className="task-row";
        row.append(make("strong",task.repo+" · "+task.branch),make("p",task.goal),make("p",statuses[task.status]||task.status));
        if(task.error)row.append(make("p",task.error));
        if(task.test_summary)row.append(make("p","Tests: "+task.test_status+" · "+task.test_summary));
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
      review.append(make("p","Tests: "+(result.task.test_status||"unavailable")+" · "+(result.task.test_summary||"No trusted test evidence.")));
      const approve=make("button","Approve reviewed changes and commit");approve.className="primary";approve.disabled=result.task.test_status!=="passed";
      approve.onclick=()=>{if(!confirm("Commit these exact reviewed changes to "+proposal.repo+" ("+proposal.branch+")? The trusted runner verified the exact proposal."))return;approve.disabled=true;void changeTask({action:"approve",id,proposalId:proposal.proposalId,approved:true})};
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
    if(!callReady()||pc||callStarting)return;
    if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){callStatus("This browser does not support secure WebRTC calls.");return}
    callStarting=true;DiamondRoyesAvatar.prepareAudio();const attempt=++callAttempt;
    $("royesCall").disabled=true;$("royesHangup").disabled=false;callStatus("Requesting microphone permission…");
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      if(attempt!==callAttempt){stream.getTracks().forEach(track=>track.stop());return}
      mic=stream;const peer=new RTCPeerConnection();pc=peer;
      stream.getAudioTracks().forEach(track=>peer.addTrack(track,stream));
      peer.ontrack=event=>{const remote=event.streams[0]||new MediaStream([event.track]);$("royesAudio").srcObject=remote;$("royesAudio").hidden=false;DiamondRoyesAvatar.attachRemote(remote)};
      peer.onconnectionstatechange=()=>{
        if(peer!==pc)return;
        if(peer.connectionState==="connected"){callStatus(profile.assistantName+" voice connected.");DiamondRoyesAvatar.setConnection(true);if($("royesTop"))$("royesTop").textContent=profile.assistantName+" · Call";$("royesOpen")?.setAttribute("aria-label","Open "+profile.assistantName+", call connected")}
        else if(["failed","closed"].includes(peer.connectionState))void hangup("Call disconnected.");
        else if(peer.connectionState==="disconnected"){DiamondRoyesAvatar.setConnection(false);callStatus("Connection interrupted. End the call and reconnect if needed.")}
      };
      callStatus("Connecting secure voice…");
      await peer.setLocalDescription(await peer.createOffer());await waitIce(peer);
      const call=await api("/api/royes/call",{action:"start",character:profile.character,offer:{type:peer.localDescription.type,sdp:peer.localDescription.sdp}});
      if(attempt!==callAttempt){void api("/api/royes/call",{action:"close",sessionId:call.sessionId}).catch(()=>{});return}
      sessionId=call.sessionId;await peer.setRemoteDescription(call.answer);
      $("royesMute").disabled=false;$("royesHangup").disabled=false;$("royesSpeaker").disabled=!(typeof navigator.mediaDevices.selectAudioOutput==="function"&&typeof $("royesAudio").setSinkId==="function");
    }catch(error){if(attempt===callAttempt)await hangup(error.message||"Call could not start.")}
    finally{if(attempt===callAttempt)callStarting=false;syncFloat()}
  }
  async function hangup(message){
    callAttempt++;callStarting=false;DiamondRoyesAvatar.endAudio();
    const savedSession=sessionId;sessionId="";
    if(pc){pc.onconnectionstatechange=null;pc.close();pc=null}
    if(mic){mic.getTracks().forEach(track=>track.stop());mic=null}
    if(!$("royesPanel"))return;
    $("royesAudio").srcObject=null;$("royesAudio").hidden=true;$("royesMute").disabled=true;$("royesMute").textContent="Mute";$("royesHangup").disabled=true;$("royesSpeaker").disabled=true;
    $("royesCall").disabled=!callReady();if($("royesTop"))$("royesTop").textContent=profile.assistantName;$("royesOpen")?.removeAttribute("aria-label");callStatus(message);
    if(savedSession)try{await fetch("/api/royes/call",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"close",sessionId:savedSession}),keepalive:true})}catch{}
  }
  return {init,open,update,setActive,applyProfile,async runVirtualActivity(value){if(!hasRoyes()||activeAssistant!=="royes")return null;try{return await window.RoyesAvatarVisual?.command?.(value)||null;}catch{return {accepted:false,message:"The virtual 3D activity could not start."};}},getName(){return hasRoyes()?profile.assistantName:"ROYCE"},getCharacter(){return hasRoyes()?profile.character:"royce"},hasVerifiedPremiumWakeAccess,getVerifiedPremiumWakeNames(){return hasVerifiedPremiumWakeAccess()?["ROYCE","ROYES"]:[]},getVerifiedPremiumWakeProfile:verifiedWakeProfile,setThinking(value){DiamondRoyesAvatar.setThinking(value)},replyReady(){DiamondRoyesAvatar.setThinking(false);DiamondRoyesAvatar.react()}};
})();
