const LOGO_URL = "https://diamondchat.pages.dev/diamondchat-original.gif";

export async function onRequestGet() {
  try {
    const upstream = await fetch(LOGO_URL, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
      cf: { cacheTtl: 0, cacheEverything: false }
    });
    if (!upstream.ok) {
      return new Response("The original DiamondChat logo is temporarily unavailable.", {
        status: 502,
        headers: { "Cache-Control": "no-store" }
      });
    }
    const headers = new Headers({
      "Content-Type": "image/gif",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "CDN-Cache-Control": "no-store",
      "Cloudflare-CDN-Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "X-Content-Type-Options": "nosniff"
    });
    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return new Response("The original DiamondChat logo is temporarily unavailable.", {
      status: 502,
      headers: { "Cache-Control": "no-store" }
    });
  }
}
