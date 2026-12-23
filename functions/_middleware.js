import { getSessionOwner } from "./api/_auth.js";

const MAX_RESEARCH_BODY_BYTES = 16 * 1024;

function json(data, status, requestId) {
  return Response.json(data, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-request-id": requestId
    }
  });
}

async function bodyWithinLimit(request) {
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_RESEARCH_BODY_BYTES) return false;
  if (!request.body) return true;

  const reader = request.clone().body.getReader();
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return true;
      total += value.byteLength;
      if (total > MAX_RESEARCH_BODY_BYTES) {
        await reader.cancel();
        return false;
      }
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
}

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/research" || request.method !== "POST") return next();

  const requestId = crypto.randomUUID();
  if (!env.DB) {
    return json({ error: "Research workspace authentication is unavailable.", requestId }, 503, requestId);
  }

  let ownerId = null;
  try {
    ownerId = await getSessionOwner(request, env);
  } catch {
    return json({ error: "Your research session could not be verified.", requestId }, 503, requestId);
  }
  if (!ownerId) {
    return json({ error: "Start or refresh your DIAMOND workspace before using research.", requestId }, 401, requestId);
  }

  try {
    if (!(await bodyWithinLimit(request))) {
      return json({ error: "Research request is too large. Keep it under 16 KB.", requestId }, 413, requestId);
    }
  } catch {
    return json({ error: "The research request body could not be read.", requestId }, 400, requestId);
  }

  const response = await next();
  const headers = new Headers(response.headers);
  headers.set("x-request-id", requestId);
  headers.set("cache-control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
