const RELEASE = "2026.12.24.1";

export async function onRequestGet({ env }) {
  let engineVersion = "unavailable";
  try {
    if (env?.ASSISTANT?.fetch) {
      const health = await env.ASSISTANT.fetch("https://diamond-core-internal/health");
      if (health.ok) {
        const data = await health.json();
        if (typeof data?.version === "string") engineVersion = data.version;
      }
    }
  } catch {}

  return Response.json({
    product: "DiamondChat",
    release: RELEASE,
    engineVersion,
    sharedAssistant: "diamondsite-assistant",
    logo: "https://diamondchat.pages.dev/api/brand-logo",
    compatibility: 1
  }, {
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "CDN-Cache-Control": "no-store",
      "Cloudflare-CDN-Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}
