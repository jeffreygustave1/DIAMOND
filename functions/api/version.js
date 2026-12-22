const RELEASE = "2026.12.21.1";

export async function onRequestGet() {
  return Response.json({
    product: "DiamondChat",
    release: RELEASE,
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
