import {getSessionOwner} from "./_auth.js";
export async function onRequestPost({ request, env }) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  const json = (data, status=200) => new Response(JSON.stringify(data), { status, headers });
  try {
    if (!env.DB || !env.AI) return json({ error: "DIAMOND services are not configured yet." }, 503);
    const body = await request.json();
    const ownerId = await getSessionOwner(request,env);
    if (!ownerId) return json({ error: "Your guest session expired. Refresh the page to start a new workspace." }, 401);
    const message = String(body.message || "").trim();
    if (!message) return json({ error: "Write a message first." }, 400);
    if (message.length > 16000) return json({ error: "That message is too long. Please keep it under 16,000 characters." }, 413);
    // DIAMOND PERSISTENT MEMORY: keep explicit user memories across conversations.
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS user_memories (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)").run();
    const rememberMatch = message.match(/^(?:please\s+)?(?:remember|save|keep in mind|don't forget|do not forget)(?:\s+that)?[,: ]+(.{3,1800})$/i);
    const forgetMatch = message.match(/^(?:please\s+)?(?:forget|delete|remove)\s+(?:that\s+)?memory(?:\s+about)?\s+(.{2,300})$/i);
    if (rememberMatch) {
      const memory = rememberMatch[1].trim();
      const existing = await env.DB.prepare("SELECT id FROM user_memories WHERE owner_id=? AND lower(content)=lower(?)").bind(ownerId,memory).first();
      if (existing) await env.DB.prepare("UPDATE user_memories SET updated_at=? WHERE id=? AND owner_id=?").bind(new Date().toISOString(),existing.id,ownerId).run();
      else await env.DB.prepare("INSERT INTO user_memories (id,owner_id,content,created_at,updated_at) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(),ownerId,memory,new Date().toISOString(),new Date().toISOString()).run();
    }
    if (forgetMatch) await env.DB.prepare("DELETE FROM user_memories WHERE owner_id=? AND lower(content) LIKE lower(?)").bind(ownerId,"%"+forgetMatch[1].trim()+"%").run();
    const memoryRows = await env.DB.prepare("SELECT content FROM user_memories WHERE owner_id=? ORDER BY updated_at DESC LIMIT 60").bind(ownerId).all();
    const savedMemories = (memoryRows.results || []).map(x => "- " + x.content).join("\n");
    const id = String(body.conversationId || crypto.randomUUID()).slice(0, 80);
    const now = new Date().toISOString();
    const title = message.replace(/\s+/g, " ").slice(0, 72);
    await env.DB.prepare("INSERT OR IGNORE INTO conversations (id,title,owner_id,created_at,updated_at) VALUES (?,?,?,?,?)").bind(id,title,ownerId,now,now).run();
    const owns = await env.DB.prepare("SELECT id FROM conversations WHERE id=? AND owner_id=?").bind(id,ownerId).first();
    if (!owns) return json({ error: "Conversation not found in this browser session." }, 404);
    await env.DB.prepare("UPDATE conversations SET updated_at=? WHERE id=? AND owner_id=?").bind(now,id,ownerId).run();
    await env.DB.prepare("INSERT INTO messages (id,conversation_id,role,content,created_at) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(),id,"user",message,now).run();
    const rows = await env.DB.prepare("SELECT role,content FROM messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT 16").bind(id).all();
    const messages = (rows.results || []).reverse().map(x => ({ role:x.role, content:x.content }));
    messages.unshift({ role:"system", content:"You are DIAMOND, a helpful personal AI workspace assistant. Answer the user’s actual question directly and naturally. Do not give generic interface instructions unless asked. Be honest about capabilities and never claim to access files, websites, integrations, or external accounts unless they are actually available in this request. You can analyze photos attached to the current message. Video attachments are represented by a few sampled still frames; you do not receive their audio. Plug-ins are not connected yet. Do not claim to commit code or change external accounts. Use readable Markdown. Use readable Markdown. You have persistent DIAMOND memory: when the user explicitly asks you to remember or save a fact, confirm it was saved; when asked what you remember, summarize only the supplied saved memories; never claim you saved something unless the memory is present in the supplied list. Do not save sensitive personal information such as health, religion, political beliefs, sexuality, or secrets." });
    if (savedMemories) messages.unshift({ role:"system", content:"DIAMOND SAVED USER MEMORIES (persistent across chats; use when relevant, do not claim to remember anything not listed):\n"+savedMemories });
    const responseMode = String(body.responseMode || "auto").toLowerCase();
    const modeInstructions = {
      auto: "Answer naturally. Choose an appropriate level of detail for the request.",
      think: "Take extra care to analyze the request, check assumptions, consider edge cases, and verify the answer before responding. Do not reveal private chain-of-thought; provide a concise explanation of the key reasoning and conclusion.",
      intelligent: "Prioritize accuracy, context awareness, practical usefulness, and clear organization. Ask a focused clarification only when essential.",
      fast: "Give a direct, concise answer. Avoid unnecessary background unless it is needed for correctness.",
      creative: "Use imaginative, original approaches while keeping factual claims clearly distinguished from ideas."
    };
    messages.unshift({ role:"system", content: modeInstructions[responseMode] || modeInstructions.auto });
    const attachment = String(body.attachmentText || "").slice(0,12000);
    if (attachment && messages.length) messages[messages.length-1].content += "\n\nUser-provided attachment text:\n" + attachment;
    const images = Array.isArray(body.images) ? body.images.slice(0,4) : [];
    let totalImageChars = 0;
    for (const image of images) {
      if (typeof image !== "string" || !/^data:image\/(jpeg|png|webp);base64,/i.test(image)) return json({ error:"One of the attached images is not a supported JPEG, PNG, or WebP image." },400);
      totalImageChars += image.length;
    }
    if (totalImageChars > 14_000_000) return json({ error:"The selected media is too large. Please choose fewer or smaller images." },413);
    if (images.length) {
      const last = messages[messages.length-1];
      const textContent = String(last.content || "");
      last.content = [{ type:"text", text:textContent }, ...images.map(url => ({ type:"image_url", image_url:{ url } }))];
    }
    let answer = "";
    // Shared DIAMOND core: DiamondChat and DiamondSite use the same assistant Worker
    // for standard requests. Keep the local model as a safe fallback for requests
    // outside the shared endpoint's current limits (long prompts / multiple images).
    const sharedEligible = Boolean(env.ASSISTANT && typeof env.ASSISTANT.fetch === "function")
      && message.length + attachment.length + 40 <= 4000
      && images.length <= 1
      && (!images.length || images[0].length <= 4_000_000);
    if (sharedEligible) {
      const priorHistory = messages.filter(x => x.role === "user" || x.role === "assistant").slice(0, -1).slice(-8);
      const shared = await env.ASSISTANT.fetch("https://diamondchat-internal/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message: message + (attachment ? "\n\nUser-provided attachment text:\n" + attachment : ""),
          mode: ["auto","fast","think","intelligent","creative","precise"].includes(responseMode) ? responseMode : "auto",
          history: priorHistory,
          memory: (memoryRows.results || []).map(x => String(x.content).slice(0, 500)),
          screenshotAttached: images.length === 1,
          screenImage: images[0] || ""
        })
      });
      let data = {};
      try { data = await shared.json(); } catch {}
      if (!shared.ok) throw new Error(data?.error || "The shared DIAMOND engine is temporarily unavailable.");
      answer = String(data?.answer || "").trim();
    } else {
      const model = images.length ? "@cf/qwen/qwen3.8-27b" : "@cf/zai-org/glm-4.7-flash";
      const result = await env.AI.run(model, { messages, max_tokens: 1400, temperature: 0.55, ...(images.length ? { reasoning_effort: responseMode === "think" ? "xhigh" : responseMode === "intelligent" ? "medium" : "low" } : {}) });
      answer = String(result?.response || result?.choices?.[0]?.message?.content || result?.output_text || "").trim();
    }
    if (!answer) throw new Error("The AI model returned an empty answer.");
    const savedAt = new Date().toISOString();
    await env.DB.prepare("INSERT INTO messages (id,conversation_id,role,content,created_at) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(),id,"assistant",answer,savedAt).run();
    return json({ conversationId:id, answer, createdAt:savedAt });
  } catch (error) {
    return json({ error: error?.message || "DIAMOND could not complete that request. Please try again." }, 500);
  }
}
