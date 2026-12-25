import { readFile } from "node:fs/promises";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const target = process.argv[2] === "preview" ? "diamondsite-assistant-dev" : "diamondsite-assistant";
if (!accountId || !apiToken) throw new Error("Cloudflare Build credentials are missing.");
if (process.argv[2] && !["production", "preview"].includes(process.argv[2])) {
  throw new Error("Deployment target must be production or preview.");
}

const source = await readFile(new URL("./worker.js", import.meta.url));
const form = new FormData();
form.append("metadata", new Blob([JSON.stringify({ main_module: "worker.js" })], { type: "application/json" }));
form.append("worker.js", new Blob([source], { type: "application/javascript+module" }), "worker.js");
const contextSource=await readFile(new URL("./context.js", import.meta.url));
form.append("context.js",new Blob([contextSource],{type:"application/javascript+module"}),"context.js");

const apiBase = (process.env.CLOUDFLARE_API_BASE_URL || "https://api.cloudflare.com/client/v4").replace(/\/$/, "");
const response = await fetch(
  `${apiBase}/accounts/${accountId}/workers/scripts/${target}/content`,
  { method: "PUT", headers: { Authorization: `Bearer ${apiToken}` }, body: form }
);
let result;
try { result = await response.json(); } catch { result = {}; }
if (!response.ok || result.success === false) {
  throw new Error(`Cloudflare deployment failed for ${target}: ${JSON.stringify(result.errors || result)}`);
}
if (result.result?.id && result.result.id !== target) {
  throw new Error(`Cloudflare returned unexpected Worker ${result.result.id} while deploying ${target}.`);
}
process.stdout.write(JSON.stringify({
  deployed: target,
  modified_on: result.result?.modified_on || null,
  deployment_id: result.result?.deployment_id || null
}) + "\n");
