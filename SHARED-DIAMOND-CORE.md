# Shared DIAMOND AI Core

DiamondChat and DiamondSite use the same production assistant engine.

## Routing

- DiamondChat Pages Function: `/api/chat`
- DiamondSite Pages Function: `/api/assistant`
- Shared production Worker: `diamondsite-assistant`
- Shared preview Worker: `diamondsite-assistant-dev`

DiamondChat sends supported standard requests through the `ASSISTANT` service binding. Its own D1 database remains responsible for conversations and persistent user memories. Requests outside the shared Worker limits (messages over 4,000 characters, multiple images, or images over 4 MB) temporarily use DiamondChat's existing local AI fallback.

DiamondSite keeps its browser research, source-reading, citations, and search tools. Those specialist capabilities are not replaced by this shared assistant connection.

## Synchronization rule

Changes to the shared assistant's core prompt, model selection, response modes, and supported multimodal behavior belong in the shared assistant Worker. Both products consume that Worker. Product-specific UI, account storage, and specialist tools remain in their respective projects.

## Deployment bindings

- Production: `ASSISTANT -> diamondsite-assistant`
- Preview: `ASSISTANT -> diamondsite-assistant-dev`

Preview and production service bindings are configured independently in Cloudflare Pages settings. Do not add a global `[[services]]` entry to `wrangler.toml`, because that would override the preview-specific service target.

Cloudflare Pages bindings: preview uses `diamondsite-assistant-dev`; production uses `diamondsite-assistant`. The preview and production bindings are configured separately in the Pages deployment settings.

## Verification

Before enabling this on production, verify:
1. DiamondChat preview can answer a normal text prompt through the preview service binding.
2. DiamondSite preview can answer the same prompt through its assistant route.
3. Conversation persistence and saved memories remain intact in DiamondChat.
4. Image analysis still works in both products.
5. Requests outside the shared endpoint limits use the documented fallback.
