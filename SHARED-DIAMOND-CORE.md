# Shared DIAMOND Core

This repository is the single source of truth for DIAMOND's shared intelligence.

## One engine, many product surfaces

- Production engine: Cloudflare Worker `diamondsite-assistant`.
- Preview engine: Cloudflare Worker `diamondsite-assistant-dev`.
- DiamondChat calls the shared Worker through its `ASSISTANT` service binding.
- DiamondSite calls the same Worker through its `ASSISTANT` service binding.
- Diamond Lounge routes its assistant text and image-understanding requests through the same Worker; its search/research adapter and image-generation tool remain product-specific.
- Diamond Bot website-support widgets route generated replies through the same Worker while retaining per-site identity, moderation limits, conversations, and usage accounting.
- Future websites should integrate with this engine rather than copying model prompts, model routing, or vision logic into a separate backend.

Product-specific interfaces, accounts, memory stores, search indexes, browser tools, and specialist context may remain separate. Shared reasoning, response modes, vision handling, safety rules, and model selection belong here and should be changed only in this core. DIAMOND is a general-purpose assistant: being embedded in a website does not restrict its subject matter. Host-product context is optional and subordinate to the member's actual request. It should assist across general knowledge, education, writing, coding, mathematics, planning, analysis, creativity, and everyday questions, subject to the tools and evidence actually available.

## Shared browser controls

The common composer GIF, screen-sharing menu labels, and control styling are served from `diamond-ai-controls.js` on DiamondChat Pages. DiamondChat and DiamondSite import this same no-store asset, so shared composer/control changes are made once and picked up by both sites. Host-specific page layouts and backend actions remain local and must be integrated once; do not fork the shared visual control component.

DiamondChat Pages call the shared Worker through its `ASSISTANT` service binding when present. If that Pages environment lacks the binding, its server-side adapter routes through DiamondSite's existing `/api/assistant` integration; browser clients still never call the Worker directly. This fallback preserves one model/reasoning implementation and forwards DiamondChat's saved memories.

## Automatic latest-version rollout

Cloudflare Workers Builds is connected to this GitHub repository and watches `main`: 
- A merged change to the shared engine is built and deployed to the production Worker automatically.
- Pull request / branch previews deploy to `diamondsite-assistant-dev`.
- Both DiamondChat and DiamondSite already bind to these same production/preview Worker names, so they receive the current engine without separate AI deployments.
- Build validation runs `npm test && npm run check` before deployment.
- Worker source changes should be made in `workers/diamond-core/worker.js`. Do not add a second model implementation to a product frontend. An integration test also fails if DiamondChat is changed to call a local Workers AI model instead of the shared service binding.

A frontend's own Pages deployment is still needed when its UI or request adapter changes. Shared intelligence changes do not require separate AI changes in each product.

## Current shared contract

POST `/ask` JSON:
- `message`: required, up to 32,000 characters.
- `mode`: `auto`, `fast`, `think`, `intelligent`, `creative`, or `precise`.
- `history`: up to 8 user/assistant messages, with a bounded combined context.
- `memory`: up to 12 relevant memory strings.
- `images`: up to 4 JPEG, PNG, or WebP data URLs, with a 14-million-character combined limit.
- `screenImage`: backward-compatible single-image field, accepted only when `screenShareActive` or `screenshotAttached` is true.
- `screenShareActive`: must be explicitly true to activate live-screen semantics.
- `screenshotAttached`: explicit signal for an attached screenshot.
- `screenContext`: optional context used only when image/screen permission is explicitly enabled.
- `githubCapabilityStatus`: optional trusted host state for direct GitHub commit-capability questions: `{ workspace: "member" | "guest", configured: boolean, connection: "connected" | "disconnected" | "unknown" | "not_applicable" }`. DiamondChat derives it from the authenticated workspace, deployment bindings, and the member's saved GitHub connection. The Worker answers these direct questions from that verified state; it does not infer access from conversation history.

GET `/health` returns the deployed engine version and capabilities. The internal `/ask` contract also accepts an optional bounded `systemContext` string for product-specific instructions and retrieved evidence; product adapters remain responsible for labeling untrusted content.

## Adding another website

For a Cloudflare Worker backend, add a service binding named `ASSISTANT` pointing to:
- Production: `diamondsite-assistant`
- Preview: `diamondsite-assistant-dev`

Call `env.ASSISTANT.fetch("https://diamond-core-internal/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })`. Pass the user's request, relevant history and memories, and any specialist evidence the product has retrieved. Do not send a screen image unless the user explicitly enabled screen sharing or attached that image.

The Worker is intentionally not an unauthenticated public browser API. Do not expose Cloudflare service credentials or API secrets in frontend JavaScript. Non-Cloudflare sites need a trusted backend or a separately authenticated public gateway before they can call the engine.

## Deployment and local checks

The root `wrangler.toml` defines production and preview Worker names. Cloudflare Workers Builds uses the existing account build token and deploys the production Worker from `main` and preview Worker from branches. Its deploy command runs `workers/diamond-core/deploy.mjs`, which uploads the canonical Worker module through the Cloudflare API while preserving the Worker’s existing AI binding and other script settings. This avoids Wrangler’s Pages-project detection in the shared frontend repository.

Run `npm test` and `npm run check`. Tests use a fake Workers AI binding and do not make live model calls.


## Owner-approved media assignment

POST `/media-assignment` is a trusted service-binding-only, read-only catalog plan. The DiamondSite host supplies only its deployed editorial catalog (`schemaVersion:1`, original3d, photoreal, modern) and exact original-preview IDs verified available at their fixed local asset paths. No browser-provided catalog or arbitrary URL is accepted. The Core validates the original IDs, MP4 paths and known 6/8-second durations; future modern/photoreal items need the owner's reviewed, authorized file and verified music-free evidence, and same-origin approved path. The result contains channel status, finite unique title-ID sequence, duration, next mapping and aggregate accepted/rejected counts; it does not expose personal information, fetch/play/download media, confer rights, generate video, or use a model/D1. The host keeps the actual media player and schedules its visible-session checks (15-minute cache), plays only reviewed local resources, stops after the finite sequence and uses a conservative local fallback if the binding is unavailable. An empty catalog is reported as awaiting approved media; it is not an endless live feed. External creator discovery remains a separate, public-metadata-only capability and never adds playable media to this catalog.
