function clean(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\\s+/g, " ")
    .trim();
}

function attribute(tag, name) {
  const match = tag.match(new RegExp("\\b" + name + "=[\\"']([^\\"']*)[\\"']", "i"));
  return match ? match[1] : "";
}

function parseResults(html, searchQuery) {
  const links = [...html.matchAll(/<a\\b([^>]*\\bclass=["'][^"']*\\bresult__a\\b[^"']*["'][^>]*)>([\\s\\S]*?)<\\/a>/gi)];
  const snippets = [...html.matchAll(/<a\\b([^>]*\\bclass=["'][^"']*\\bresult__snippet\\b[^"']*["'][^>]*)>([\\s\\S]*?)<\\/a>/gi)];
  return links.map((match, index) => {
    let href = attribute(match[1], "href").replace(/&amp;/g, "&");
    try {
      const parsed = new URL(href, "https://duckduckgo.com");
      href = parsed.searchParams.get("uddg") || parsed.href;
    } catch {
      return null;
    }
    let parsedUrl;
    try { parsedUrl = new URL(href); } catch { return null; }
    if (!["http:", "https:"].includes(parsedUrl.protocol) || /(^|\\.)duckduckgo\\.com$/i.test(parsedUrl.hostname)) return null;
    const title = clean(match[2]);
    const snippet = clean(snippets[index]?.[2] || "");
    if (!title || !snippet) return null;
    return {
      url: parsedUrl.href,
      title: title.slice(0, 240),
      snippet: snippet.slice(0, 1200),
      searchQuery
    };
  }).filter(Boolean);
}

export async function onRequestPost({ request, env }) {
  const json = (data, status = 200) => new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
  try {
    const body = await request.json();
    const query = String(body.query || "").trim();
    if (!query || query.length > 300) return json({ error: "Enter a search topic under 300 characters." }, 400);
    if (!env.ASSISTANT || typeof env.ASSISTANT.fetch !== "function") {
      return json({ error: "The shared DIAMOND engine is not connected to this environment." }, 503);
    }

    // Fan out across complementary search angles so research is not limited to one narrow result page.
    const searchQueries = [...new Set([query, query + " official sources", query + " research and analysis"])];
    const responses = await Promise.all(searchQueries.map(async searchQuery => {
      try {
        const response = await fetch("https://html.duckduckgo.com/html/?q=" + encodeURIComponent(searchQuery), {
          headers: { "user-agent": "Mozilla/5.0 (compatible; DIAMONDResearch/2.0)" }
        });
        if (!response.ok) return [];
        return parseResults(await response.text(), searchQuery);
      } catch {
        return [];
      }
    }));

    const seen = new Set();
    const sources = [];
    for (const result of responses.flat()) {
      const key = result.url.replace(/#.*$/, "").replace(/\\/$/, "").toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      sources.push(result);
      if (sources.length >= 18) break;
    }
    if (!sources.length) return json({ error: "No useful search results were returned. Try a more specific phrase." }, 502);

    const evidence = sources.map((source, index) =>
      "[" + (index + 1) + "] " + source.title + "\\n" +
      "URL: " + source.url + "\\n" +
      "Search angle: " + source.searchQuery + "\\n" +
      "Search-result summary (not the full page): " + source.snippet
    ).join("\\n\\n");
    const prompt = [
      "Research the user's question using the supplied web-search evidence.",
      "Write a useful, well-structured answer rather than a generic summary.",
      "Compare evidence across sources, identify agreement and disagreement, and prioritize primary or official sources when relevant.",
      "Cite factual claims inline with the exact source numbers, such as [1] or [2]. End with a compact Sources list using the supplied URLs.",
      "Search snippets are incomplete evidence, not full articles. Do not imply that you opened or read a page. If the evidence does not establish a claim, say what remains uncertain.",
      "Do not invent facts, quotations, dates, statistics, or source details. If results are weak or repetitive, disclose that limitation.",
      "User query: " + query,
      "Web-search evidence:",
      evidence
    ].join("\\n\\n");

    const shared = await env.ASSISTANT.fetch("https://diamond-core-internal/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: prompt, mode: "intelligent" })
    });
    let data = {};
    try { data = await shared.json(); } catch {}
    if (!shared.ok) return json({ error: data?.error || "The shared DIAMOND engine is temporarily unavailable." }, shared.status);
    const answer = String(data?.answer || "").trim();
    if (!answer) return json({ error: "The shared DIAMOND engine returned an empty research answer." }, 502);
    return json({ answer, sources, engine: "diamond-core", sourceCount: sources.length });
  } catch (error) {
    return json({ error: error?.message || "Research failed. Please try again." }, 500);
  }
}
