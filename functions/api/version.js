import {getSharedAssistantHealth} from "../_shared-assistant.js";

const RELEASE = "2026.12.24.4";
const CONTROL_ASSET = "https://diamondchat.pages.dev/diamond-ai-controls.js";

export async function onRequestGet({ env }) {
  const health = await getSharedAssistantHealth(env);
  return Response.json({
    product: "DiamondChat",
    assistantName: "Diamond",
    release: RELEASE,
    sharedUiRelease: RELEASE,
    engineVersion: health.version,
    routing: health.routing,
    sharedAssistant: "diamondsite-assistant",
    logo: "https://diamondchat.pages.dev/api/brand-logo",
    sharedControls: CONTROL_ASSET,
    watchdog: "https://diamondchat.pages.dev/diamond-watchdog-manifest.json",
    compatibility: 1,
    capabilities: health.capabilities || {},
    modes: health.modes || [],
    modePolicy: health.modePolicy || null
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
