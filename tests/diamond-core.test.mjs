import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../workers/diamond-core/worker.js";
import { onRequestPost as researchRequest } from "../functions/api/research.js";

function fakeAI() {
  const calls = [];
  return {
    calls,
    binding: {
      async run(model, options) {
        calls.push({ model, options });
        return { response: "test answer" };
      }
    }
  };
}

test("health endpoint advertises shared engine capabilities", async () => {
  const response = await worker.fetch(new Request("https://core.test/health"), {});
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.engine, "diamond-core");
  assert.equal(data.capabilities.multipleImages, true);
});

test("accepts a long prompt through the shared engine", async () => {
  const ai = fakeAI();
  const response = await worker.fetch(new Request("https://core.test/ask", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "x".repeat(12000), mode: "intelligent" })
  }), { AI: ai.binding });
  assert.equal(response.status, 200);
  assert.equal(ai.calls.length, 1);
  assert.equal(ai.calls[0].model, "@cf/zai-org/glm-4.7-flash");
});

test("sends multiple attached images through the same vision request", async () => {
  const ai = fakeAI();
  const image = "data:image/png;base64,AAAA";
  const response = await worker.fetch(new Request("https://core.test/ask", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "Compare these", images: [image, image, image] })
  }), { AI: ai.binding });
  assert.equal(response.status, 200);
  assert.equal(ai.calls.length, 1);
  const content = ai.calls[0].options.messages.at(-1).content;
  assert.equal(content.filter(part => part.type === "image_url").length, 3);
});

test("never treats an ordinary message as permission to view the screen", async () => {
  const ai = fakeAI();
  const response = await worker.fetch(new Request("https://core.test/ask", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "Can you see my screen?", screenImage: "data:image/png;base64,AAAA" })
  }), { AI: ai.binding });
  assert.equal(response.status, 200);
  assert.match(ai.calls[0].options.messages[0].content, /SCREEN ACCESS IS OFF/);
  assert.equal(ai.calls[0].options.messages.at(-1).content, "Can you see my screen?");
});

test("rejects an enabled screen share without a frame", async () => {
  const response = await worker.fetch(new Request("https://core.test/ask", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "live screen-observation mode", screenShareActive: true })
  }), { AI: fakeAI().binding });
  assert.equal(response.status, 422);
});

test("rejects more than four images instead of silently truncating", async () => {
  const ai = fakeAI();
  const image = "data:image/png;base64,AAAA";
  const response = await worker.fetch(new Request("https://core.test/ask", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "Compare these", images: [image, image, image, image, image] })
  }), { AI: ai.binding });
  assert.equal(response.status, 413);
  assert.equal(ai.calls.length, 0);
});

test("DiamondChat stays on the shared engine and cannot drift to a local model", async () => {
  const chatSource = await readFile(new URL("../functions/api/chat.js", import.meta.url), "utf8");
  assert.match(chatSource, /env\.ASSISTANT\.fetch/);
  assert.doesNotMatch(chatSource, /env\.AI\.run/);
  assert.doesNotMatch(chatSource, /@cf\/(?:qwen|zai-org)\//);
});

test("web research fans out across search angles and summarizes only through the shared engine", async () => {
  const originalFetch = globalThis.fetch;
  const searchCalls = [];
  const sharedCalls = [];
  globalThis.fetch = async url => {
    searchCalls.push(String(url));
    const index = searchCalls.length;
    const html = [
      '<a class="result__a" href="https://source' + index + '.example/article">Source ' + index + ' title</a>',
      '<a class="result__snippet">Evidence summary ' + index + '</a>',
      '<a class="result__a" href="https://second' + index + '.example/report">Second ' + index + ' title</a>',
      '<a class="result__snippet">Second evidence ' + index + '</a>'
    ].join("");
    return new Response(html, { status: 200 });
  };
  try {
    const response = await researchRequest({
      request: new Request("https://diamondchat.test/api/research", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: "AI search quality" })
      }),
      env: {
        ASSISTANT: {
          async fetch(url, options) {
            sharedCalls.push({ url, payload: JSON.parse(options.body) });
            return Response.json({ answer: "Research answer with citations [1] and [2]." });
          }
        }
      }
    });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(searchCalls.length, 3);
    assert.equal(data.sourceCount, 6);
    assert.equal(data.engine, "diamond-core");
    assert.equal(sharedCalls.length, 1);
    assert.equal(sharedCalls[0].payload.mode, "intelligent");
    assert.match(sharedCalls[0].payload.message, /Source 1 title/);
    assert.match(sharedCalls[0].payload.message, /Second 3 title/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
