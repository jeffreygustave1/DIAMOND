import {getSharedAssistantVersion} from "../_shared-assistant.js";

const RELEASE = "2026.12.24.2";

export async function onRequestGet({ env }) {
  const engineVersion = await getSharedAssistantVersion(env);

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
