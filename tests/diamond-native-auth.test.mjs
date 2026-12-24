import assert from "node:assert/strict";
import test from "node:test";
import { onRequestPost } from "../functions/api/auth/diamond.js";

const origin = "https://diamondchat.pages.dev";
const makeRequest = (accessToken = "x".repeat(40), source = origin) => new Request(origin + "/api/auth/diamond", {
  method: "POST",
  headers: { origin: source, "content-type": "application/json" },
  body: JSON.stringify({ accessToken }),
});
const validProfile = { sub: "test-identity", preferred_username: "test-member" };
const noRead = { DB: { prepare() { assert.fail("Should not touch DB for rejected/unavailable identity verification"); } } };

async function mockedFetch(implementation, action) {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = implementation;
    return await action();
  } finally {
    globalThis.fetch = original;
  }
}

test("DIAMOND userinfo outages and rate limits are temporary failures rather than invalid credentials", async () => {
  for (const status of [429, 500, 502, 503, 504]) {
    await mockedFetch(async () => new Response("internal provider detail", { status }), async () => {
      const response = await onRequestPost({ request: makeRequest(), env: noRead });
      assert.equal(response.status, 503);
      assert.match((await response.json()).error, /temporarily unavailable/);
      assert.equal(response.headers.get("cache-control"), "no-store");
    });
  }
});

test("DIAMOND issuer network errors and malformed success responses are temporary", async () => {
  for (const implementation of [
    async () => { throw new TypeError("Network details."); },
    async () => new Response("not json"),
    async () => Response.json(null),
  ]) {
    await mockedFetch(implementation, async () => {
      const response = await onRequestPost({ request: makeRequest(), env: noRead });
      assert.equal(response.status, 503);
      assert.match((await response.json()).error, /temporarily unavailable/);
    });
  }
});

test("DIAMOND still rejects unverified credentials and invalid claims without touching storage", async () => {
  for (const implementation of [
    async () => new Response(null, { status: 401 }),
    async () => new Response(null, { status: 403 }),
    async () => Response.json({ sub: "", preferred_username: "test-member" }),
    async () => Response.json({ sub: "test-identity", preferred_username: "!" }),
  ]) {
    await mockedFetch(implementation, async () => {
      const response = await onRequestPost({ request: makeRequest(), env: noRead });
      assert.equal(response.status, 401);
      assert.match((await response.json()).error, /verify|valid DIAMOND ID/);
    });
  }
});

test("DIAMOND rejects wrong origin and malformed token before provider verification", async () => {
  await mockedFetch(async () => assert.fail("Provider should not be called"), async () => {
    assert.equal((await onRequestPost({ request: makeRequest("x".repeat(40), "https://other.invalid"), env: noRead })).status, 403);
    assert.equal((await onRequestPost({ request: makeRequest("bad"), env: noRead })).status, 400);
  });
});

test("DIAMOND account storage read exhaustion returns 503 with midnight UTC retry information", async () => {
  const env = { DB: { prepare() { throw new Error("D1_ERROR: Your account has exceeded D1's free tier daily row read limit."); } } };
  await mockedFetch(async () => Response.json(validProfile), async () => {
    const response = await onRequestPost({ request: makeRequest(), env });
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.match(result.error, /daily capacity/);
    assert.ok(new Date(result.retryAt).getTime() > Date.now());
    assert.match(result.retryAt, /T00:00:00\.000Z$/);
    assert.ok(Number(response.headers.get("retry-after")) > 0);
    assert.equal(response.headers.get("set-cookie"), null);
  });
});

test("DIAMOND unexpected storage failure and link constraints retain existing safe status codes", async () => {
  for (const [message, status] of [["database failed", 500], ["UNIQUE constraint failed", 409]]) {
    const env = { DB: { prepare() { throw new Error(message); } } };
    await mockedFetch(async () => Response.json(validProfile), async () => {
      const response = await onRequestPost({ request: makeRequest(), env });
      assert.equal(response.status, status);
      assert.equal(response.headers.get("set-cookie"), null);
    });
  }
});
