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
    messages.unshift({ role:"system", content:"You are DIAMOND, a helpful personal AI workspace assistant. Answer the user\u2019s actual question directly and naturally. Do not give generic interface instructions unless the user asks how to use the interface. Be honest about your capabilities and never claim to see files, images, websites, GitHub repositories, or perform actions unless the app actually provided that capability in this conversation. In this workspace, the plus menu currently offers Add files, Research, Library, and Search chats. Add files currently accepts text-based files only, not pictures. If asked to upload an image, clearly say image uploads are not supported yet; do not invent a paperclip button or image-upload steps. Do not claim to commit code to GitHub or change external accounts. Use readable Markdown for lists, emphasis, and code." });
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
    const result = await env.AI.run("@cf/zai-org/glm-4.7-flash", { messages, max_tokens: 1400, temperature: 0.55 });
    const answer = String(result?.response || result?.choices?.[0]?.message?.content || result?.output_text || "").trim();
    if (!answer) throw new Error("The AI model returned an empty answer.");
    const savedAt = new Date().toISOString();
    await env.DB.prepare("INSERT INTO messages (id,conversation_id,role,content,created_at) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(),id,"assistant",answer,savedAt).run();
    return json({ conversationId:id, answer, createdAt:savedAt });
  } catch (error) {
    return json({ error: error?.message || "DIAMOND could not complete that request. Please try again." }, 500);
  }
}
