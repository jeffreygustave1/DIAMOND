import test from "node:test";
import assert from "node:assert/strict";
import { askSharedAssistant } from "../functions/_shared-assistant.js";

test("shared assistant requests prefer the configured Worker binding", async () => {
  let target;
  const expected = Response.json({ answer: "shared worker" });
  const response = await askSharedAssistant({
    ASSISTANT: {
      async fetch(url, init) {
        target = { url, init };
        return expected;
      }
    }
  }, { message: "Hello", mode: "auto" });
  assert.equal(response, expected);
  assert.equal(target.url, "https://diamond-core-internal/ask");
  assert.equal(JSON.parse(target.init.body).message, "Hello");
});

test("missing Worker binding routes through DiamondSite's existing shared-engine endpoint", async () => {
  const originalFetch = globalThis.fetch;
  let target;
  globalThis.fetch = async (url, init) => {
    target = { url, init };
    return Response.json({ answer: "shared gateway" });
  };
  try {
    const response = await askSharedAssistant({}, {
      message: "Hello",
      memory: ["prefers concise answers"],
      mode: "intelligent"
    });
    assert.equal(response.status, 200);
    assert.equal(target.url, "https://diamondsite.pages.dev/api/assistant");
    assert.equal(target.init.headers.origin, "https://diamondsite.pages.dev");
    assert.deepEqual(JSON.parse(target.init.body).memory, ["prefers concise answers"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
