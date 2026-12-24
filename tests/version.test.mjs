import test from "node:test";
import assert from "node:assert/strict";
import { onRequestGet } from "../functions/api/version.js";

test("version endpoint reports when the shared engine version cannot be checked", async () => {
  const response = await onRequestGet({ env: {} });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.release, "2026.12.24.1");
  assert.equal(body.engineVersion, "unavailable");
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
