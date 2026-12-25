const INTERNAL_ASK_URL = "https://diamond-core-internal/ask";
const INTERNAL_HEALTH_URL = "https://diamond-core-internal/health";
const SHARED_GATEWAY_URL = "https://diamondsite.pages.dev/api/assistant";
const SHARED_VERSION_URL = "https://diamondsite.pages.dev/api/version";
const SHARED_SITE_ORIGIN = "https://diamondsite.pages.dev";

export async function askSharedAssistant(env, payload) {
  const request = {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  };
  if (typeof env?.ASSISTANT?.fetch === "function") {
    return env.ASSISTANT.fetch(INTERNAL_ASK_URL, request);
  }
  return fetch(SHARED_GATEWAY_URL, {
    ...request,
    headers: { ...request.headers, origin: SHARED_SITE_ORIGIN },
    signal: AbortSignal.timeout(20000)
  });
}

// Both first-party Support surfaces use the same internal role endpoint. The
// endpoint owns its role instructions; no client prompt, identity, or memory.
export async function askDiamondSupport(env,{message,history}) {
  if(typeof env?.ASSISTANT?.fetch!=="function")return Response.json({error:"Diamond Support is unavailable."},{status:503});
  const response=await env.ASSISTANT.fetch("https://diamond-core-internal/support",{
    method:"POST",headers:{"content-type":"application/json","x-diamond-support-surface":"diamondchat"},
    body:JSON.stringify({message,history})
  });
  if(response.ok&&response.headers.get("X-Diamond-Support-Role")!=="diamond-support")return Response.json({error:"The shared Diamond Support service has not been verified."},{status:503});
  return response;
}

export async function getSharedAssistantHealth(env) {
  try {
    if (typeof env?.ASSISTANT?.fetch === "function") {
      const health = await env.ASSISTANT.fetch(INTERNAL_HEALTH_URL);
      if (health.ok) {
        const data = await health.json();
        if (typeof data?.version === "string") return { ...data, routing: "direct-binding" };
      }
    }
  } catch {}

  try {
    const response = await fetch(SHARED_VERSION_URL, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      const data = await response.json();
      if (typeof data?.sharedDiamondChatRelease === "string") return { version: data.sharedDiamondChatRelease, routing: "shared-gateway", modes: data.modes, modePolicy: data.modePolicy };
    }
  } catch {}
  return { version: "unavailable", routing: "unavailable" };
}

export async function getSharedAssistantVersion(env) {
  return (await getSharedAssistantHealth(env)).version;
}
