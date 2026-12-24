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
