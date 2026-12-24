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
    assert.equal(body.release, "2026.12.24.3");
    assert.equal(body.routing, "shared-gateway");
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
          return Response.json({ version: "2026.12.23.1", modes: [{ id: "auto", label: "Auto", description: "Balanced", access: "free" }], modePolicy: { premiumEnabled: false, entitlementAuthority: "authenticated-server-only" } });
        }
      }
    }
  });
  const body = await response.json();
  assert.equal(body.engineVersion, "2026.12.23.1");
  assert.equal(body.routing, "direct-binding");
  assert.equal(body.modes[0].id, "auto");
  assert.equal(body.modePolicy.entitlementAuthority, "authenticated-server-only");
});
