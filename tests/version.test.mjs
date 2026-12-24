import test from "node:test";
import assert from "node:assert/strict";
import { onRequestGet } from "../functions/api/version.js";

test("version endpoint uses the shared DiamondSite engine when the local binding is missing", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.equal(url, "https://diamondsite.pages.dev/api/version");
    return Response.json({ sharedDiamondChatRelease: "2026.12.23.1" });
  };
  try {
    const response = await onRequestGet({ env: {} });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.release, "2026.12.24.2");
    assert.equal(body.engineVersion, "2026.12.23.1");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("version endpoint reports the shared engine health version", async () => {
  const response = await onRequestGet({
    env: {
      ASSISTANT: {
        async fetch() {
          return Response.json({ version: "2026.12.23.1" });
        }
      }
    }
  });
  const body = await response.json();
  assert.equal(body.engineVersion, "2026.12.23.1");
});
