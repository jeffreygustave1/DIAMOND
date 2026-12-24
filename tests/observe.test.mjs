import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/observe.js";

test("live observation forwards explicit frames to the shared engine without persistence", async () => {
  const calls = [];
  const image = "data:image/jpeg;base64,AAAA";
  const response = await onRequestPost({
    request: new Request("https://diamondchat.test/api/observe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ image, previousObservation: "Previous visible state." })
    }),
    data: { ownerId: "member-1" },
    env: {
      ASSISTANT: {
        async fetch(url, options) {
          calls.push({ url, body: JSON.parse(options.body) });
          return Response.json({ answer: "[NO_UPDATE]" });
        }
      }
    }
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.answer, "[NO_UPDATE]");
  assert.equal(calls.length, 1);
  assert.match(calls[0].body.message, /live screen-observation mode/);
  assert.match(calls[0].body.message, /Never summarize or inventory the whole page/);
  assert.match(calls[0].body.screenContext,/fresh frame from the live feed, not a static attachment/);
  assert.match(calls[0].body.message, /Previous visible state/);
  assert.equal(calls[0].body.screenShareActive, true);
  assert.deepEqual(calls[0].body.images, [image]);
  assert.doesNotMatch(JSON.stringify(calls), /conversationId|INSERT INTO/);
});

test("live observation rejects missing session and invalid image data", async () => {
  const request = body => new Request("https://diamondchat.test/api/observe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const noSession = await onRequestPost({ request: request({ image: "data:image/jpeg;base64,AAAA" }), env: {} });
  assert.equal(noSession.status, 401);

  const invalidImage = await onRequestPost({
    request: request({ image: "data:image/png;base64,AAAA" }),
    data: { ownerId: "member-1" },
    env: { ASSISTANT: { async fetch() { throw new Error("must not call"); } } }
  });
  assert.equal(invalidImage.status, 400);
});
