import {getSessionOwner} from "./_auth.js";
import {sameOrigin} from "./auth/_shared.js";
function clean(s) { return String(s || "").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#x27;|&#39;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim(); }
export async function onRequestPost({ request, env }) {
  const json = (data,status=200) => new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
  try {
    if (!sameOrigin(request)) return json({error:"Request origin could not be verified."},403);
    if (!await getSessionOwner(request,env)) return json({error:"Your workspace session expired. Refresh the page and try again."},401);
    if (!env.AI) return json({error:"Research AI is not configured yet."},503);
    const body=await request.json(); const query=String(body.query||"").trim();
    if (!query || query.length>300) return json({error:"Enter a search topic under 300 characters."},400);
    const response=await fetch("https://html.duckduckgo.com/html/?q="+encodeURIComponent(query),{headers:{"user-agent":"Mozilla/5.0 (compatible; DIAMONDResearch/1.0)"}});
    if(!response.ok) return json({error:"The search provider is temporarily unavailable."},502);
    const html=await response.text();
    const matches=[...html.matchAll(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g)].slice(0,7);
    const sources=matches.map(m=>{let href=m[1].replace(/&amp;/g,"&");try{const parsed=new URL(href,"https://duckduckgo.com");href=parsed.searchParams.get("uddg")?decodeURIComponent(parsed.searchParams.get("uddg")):parsed.href;}catch{}return {url:href,title:clean(m[2]),snippet:clean(m[3])};}).filter(x=>/^https?:\/\//i.test(x.url)&&!x.url.includes("duckduckgo.com/l/"));
    if(!sources.length) return json({error:"No useful search results were returned. Try a more specific phrase."},404);
    const prompt="You are DIAMOND Research. Write a concise, balanced research brief answering the user's query using only the search results below. Distinguish facts from uncertainty. Cite claims inline using [1], [2], etc. Do not invent facts. End with a short Sources list.\nQUERY: "+query+"\nRESULTS:\n"+sources.map((s,i)=>"["+ (i+1)+"] "+s.title+"\n"+s.snippet+"\n"+s.url).join("\n\n");
    const result=await env.AI.run("@cf/zai-org/glm-4.7-flash",{messages:[{role:"user",content:prompt}],max_tokens:1500,temperature:0.3});
    const answer=String(result?.response||result?.choices?.[0]?.message?.content||"").trim();
    return json({answer,sources});
  } catch(e) { return json({error:e?.message||"Research failed. Please try again."},500); }
}
