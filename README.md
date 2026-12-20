# DIAMOND

DIAMOND is a browser-based AI workspace deployed on Cloudflare Pages at https://diamondchat.pages.dev.

## Architecture

- Static responsive frontend in `index.html`.
- Pages Functions under `functions/api/` for AI chat, web research, and conversation retrieval.
- Cloudflare Workers AI binding `AI`, using `@cf/zai-org/glm-4.7-flash`.
- Cloudflare D1 binding `DB` backed by the `diamondchat-data` database.
- Conversation history is stored in D1 and a local browser cache.

## Features in this build

- AI chat endpoint: `POST /api/chat`.
- Web research endpoint: `POST /api/research`, which searches DuckDuckGo and asks the model to prepare a sourced brief.
- Conversation history endpoint: `GET /api/conversations` and `GET /api/conversations?id=<id>`.
- Private conversation search endpoint: `GET /api/conversation-search?q=<text>` searches conversation titles and saved message text within the active workspace.
- Member account data export: `GET /api/account/export` downloads the signed-in account's recent conversations, messages, and Library entries as JSON.
- Member account endpoints: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, and `POST /api/auth/change-password` for signed-in password changes.
- Account passwords are hashed with PBKDF2-HMAC-SHA-256 (310,000 iterations) and random salts. Sessions use random, hashed, HTTP-only, Secure, SameSite=Lax cookies. Authentication attempts are rate-limited.
- Library entries can be saved, listed, opened, and deleted through `/api/library`; guest content is migrated when a guest registers or signs into an account.
- Text-based file attachments (.txt, .md, .csv, .json, .html, .xml, .log), limited to 2 MB in the browser UI.
- Responsive sidebar, conversation search, and appearance setting.

## Limits / next work

- Workers AI free allocation is 10,000 Neurons per account per day; requests can fail after the allowance is exhausted.
- Member registration and sign-in are implemented with server-issued account sessions. Conversations and Library entries are stored in D1 by workspace owner and can be loaded on another device after signing in.
- AI chat, Library write/delete actions, and research requests reject cross-origin requests; research also requires an active guest or member workspace session.
- After registration or sign-in, the browser reloads the account's cloud conversation list instead of leaving the previous guest/device cache on screen.
- Email verification and email-based password recovery are not yet available. Signed-in members can change their password; doing so signs out the account’s other active sessions. PDF/image parsing and stronger per-user abuse controls remain future work.
- The supplied Golden Diamond Chat Bubble artwork is integrated into the DIAMOND icon treatment.

## Deployment

Cloudflare Pages project: `diamondchat`, connected to GitHub repository `jeffreygustave1/DIAMOND` on branch `main`. Wrangler configuration is in `wrangler.toml`.
