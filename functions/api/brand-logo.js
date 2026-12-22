const LOGO_PATH = "/diamondchat-original.gif";

export async function onRequestGet(context) {
  try {
    // Serve the original GIF from this Pages deployment's static asset store.
    // Do not fetch the public hostname: that loops back through this same
    // Pages Function and can fail with a 502.
    const assetUrl = new URL(LOGO_PATH, context.request.url);
    const assetRequest = new Request(assetUrl.toString(), {
      method: "GET",
      headers: context.request.headers
    });
    const upstream = await context.env.ASSETS.fetch(assetRequest);

    if (!upstream.ok) {
      return new Response("The original DiamondChat logo asset is unavailable.", {
        status: 404,
        headers: { "Cache-Control": "no-store" }
      });
    }

    const headers = new Headers(upstream.headers);
    headers.set("Content-Type", "image/gif");
    headers.set("Cache-Control", "public, max-age=300, s-maxage=300");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Cross-Origin-Resource-Policy", "cross-origin");

    return new Response(upstream.body, {
      status: 200,
      headers
    });
  } catch (error) {
    return new Response("The original DiamondChat logo could not be served.", {
      status: 502,
      headers: { "Cache-Control": "no-store" }
    });
  }
}
