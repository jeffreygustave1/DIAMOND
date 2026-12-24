import { getSessionOwner } from "./api/_auth.js";

const ROUTES = new Map([
  ["/api/premium/checkout", { maxBytes: 4 * 1024, label: "Premium sandbox checkout" }],
  ["/api/royes/profile", { maxBytes: 8 * 1024, label: "ROYES preferences" }],
  ["/api/royes/tasks", { maxBytes: 32 * 1024, label: "ROYES task" }],
  ["/api/royes/call", { maxBytes: 32 * 1024, label: "ROYES call" }],
  ["/api/chat", { maxBytes: 20 * 1024 * 1024, label: "Chat" }],
  ["/api/research", { maxBytes: 16 * 1024, label: "Research" }],
  ["/api/observe", { maxBytes: 8 * 1024 * 1024, label: "Screen observation" }],
  ["/api/github/proposals", { maxBytes: 32 * 1024, label: "GitHub proposal" }],
  ["/api/github/commit", { maxBytes: 4 * 1024, label: "GitHub commit" }],
  ["/api/github/disconnect", { maxBytes: 4 * 1024, label: "GitHub disconnect" }]
]);

function json(data, status, requestId) {
  return Response.json(data, {
    status,
    headers: { "cache-control": "no-store", "x-request-id": requestId }
  });
}

async function bodyWithinLimit(request, maxBytes) {
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) return false;
  if (!request.body) return true;

  const reader = request.clone().body.getReader();
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return true;
      total += value.byteLength;
      if (total > maxBytes) {
        await Promise.allSettled([reader.cancel(), request.body.cancel()]);
        return false;
      }
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
}

export async function onRequest({ request, env, next, data }) {
  const url = new URL(request.url);
  const policy = request.method === "POST" ? ROUTES.get(url.pathname) : null;
  if (!policy) return next();

  const requestId = crypto.randomUUID();
  let ownerId = null;
  try {
    ownerId = await getSessionOwner(request, env);
  } catch (error) {
    if (/D1_ERROR|row read limit|free tier daily/i.test(String(error?.message || error))) {
      return json({ error: "DIAMOND's workspace database has reached its Cloudflare daily read limit. Chat storage is temporarily paused; try again after the quota resets or ask the workspace owner to upgrade the database plan.", requestId }, 503, requestId);
    }
    return json({ error: "Your DIAMOND workspace session could not be verified.", requestId }, 503, requestId);
  }
  if (!ownerId) {
    return json({ error: "Start or refresh your DIAMOND workspace before continuing.", requestId }, 401, requestId);
  }
  if (data) data.ownerId = ownerId;

  try {
    if (!(await bodyWithinLimit(request, policy.maxBytes))) {
      const limit = policy.maxBytes / (1024 * 1024);
      const size = limit >= 1 ? limit + " MB" : (policy.maxBytes / 1024) + " KB";
      return json({ error: policy.label + " request is too large. Keep it under " + size + ".", requestId }, 413, requestId);
    }
  } catch {
    return json({ error: "The " + policy.label.toLowerCase() + " request body could not be read.", requestId }, 400, requestId);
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
