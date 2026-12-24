export async function onRequestPost({ request, env, data }) {
  const json = (body, status = 200) => Response.json(body, {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
  if (!data?.ownerId) return json({ error: "Your DIAMOND workspace session could not be verified." }, 401);
  if (!env.ASSISTANT || typeof env.ASSISTANT.fetch !== "function") {
    return json({ error: "The shared DIAMOND engine is not connected to this environment." }, 503);
  }

  try {
    const body = await request.json();
    const image = typeof body.image === "string" ? body.image : "";
    if (!/^data:image\/jpeg;base64,/i.test(image)) {
      return json({ error: "The live screen frame is missing or unsupported. Turn screen viewing off and try again." }, 400);
    }
    const observation = typeof body.previousObservation === "string"
      ? body.previousObservation.slice(0, 1200)
      : "";
    const shared = await env.ASSISTANT.fetch("https://diamond-core-internal/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: "live screen-observation mode. Observe this current frame and report only a meaningful change, visible error, or actionable detail. Do not narrate unchanged content." +
          (observation ? "\n\nPrevious observation for change detection:\n" + observation : ""),
        mode: "fast",
        screenShareActive: true,
        screenImage: image,
        images: [image],
        screenshotAttached: true,
        screenContext: "The member explicitly enabled continuous live screen viewing and selected a browser tab or window. This is a fresh frame. Observe only visible content."
      })
    });
    let result = {};
    try { result = await shared.json(); } catch {}
    if (!shared.ok) return json({ error: result?.error || "Live screen analysis is temporarily unavailable." }, shared.status);
    const answer = String(result?.answer || "").trim();
    if (!answer) return json({ error: "The shared DIAMOND engine returned no screen observation." }, 502);
    return json({ answer, engine: "diamond-core" });
  } catch (error) {
    const message = String(error?.message || "");
    if (/D1_ERROR|row read limit|free tier daily/i.test(message)) {
      return json({ error: "DIAMOND's workspace database has reached its Cloudflare daily read limit. Live screen viewing is temporarily paused; try again after the quota resets or ask the workspace owner to upgrade the database plan." }, 503);
    }
    return json({ error: message || "DIAMOND could not analyze this screen frame." }, 500);
  }
}
