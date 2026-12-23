import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/_middleware.js";

function sessionEnv(ownerId = "guest-owner") {
  return {
    DB: {
      prepare() {
        return {
          bind() { return this; },
          async first() { return ownerId ? { owner_id: ownerId } : null; }
        };
      }
    }
  };
}

test("research endpoint rejects requests without a workspace session", async () => {
  let continued = false;
  const response = await onRequest({
    request: new Request("https://diamondchat.test/api/research", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "test" })
    }),
    env: sessionEnv(),
    next: async () => { continued = true; return new Response("unexpected"); }
  });
  assert.equal(response.status, 401);
  assert.equal(continued, false);
  assert.ok(response.headers.get("x-request-id"));
});

test("research endpoint rejects oversized declared bodies before the handler runs", async () => {
  let continued = false;
  const response = await onRequest({
    request: new Request("https://diamondchat.test/api/research", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cookie": "diamond_guest=" + "a".repeat(43),
        "content-length": String(16 * 1024 + 1)
      },
      body: "{}"
    }),
    env: sessionEnv(),
    next: async () => { continued = true; return new Response("unexpected"); }
  });
  assert.equal(response.status, 413);
  assert.equal(continued, false);
});

test("research endpoint passes authenticated bounded requests and adds a request ID", async () => {
  const response = await onRequest({
    request: new Request("https://diamondchat.test/api/research", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cookie": "diamond_guest=" + "a".repeat(43)
      },
      body: JSON.stringify({ query: "bounded query" })
    }),
    env: sessionEnv(),
    next: async () => new Response(JSON.stringify({ ok: true }), {
      headers: { "content-type": "application/json" }
    })
  });
  assert.equal(response.status, 200);
  assert.ok(response.headers.get("x-request-id"));
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { ok: true });
});

test("research guard leaves unrelated routes unchanged", async () => {
  let continued = false;
  const response = await onRequest({
    request: new Request("https://diamondchat.test/api/chat", { method: "POST", body: "{}" }),
    env: {},
    next: async () => { continued = true; return new Response("ok"); }
  });
  assert.equal(response.status, 200);
  assert.equal(continued, true);
});
