import {getSessionOwner} from "./_auth.js";
import {sameOrigin} from "./auth/_shared.js";
export async function onRequestPost({ request, env }) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  const json = (data, status=200) => new Response(JSON.stringify(data), { status, headers });
  try {
    if (!sameOrigin(request)) return json({error:"Request origin could not be verified."},403);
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
