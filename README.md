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
- Member account endpoints: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, and `GET /api/auth/me`.
- Account passwords are hashed with PBKDF2-HMAC-SHA-256 (310,000 iterations) and random salts. Sessions use random, hashed, HTTP-only, Secure, SameSite=Lax cookies. Authentication attempts are rate-limited.
- Library entries can be saved, listed, opened, and deleted through `/api/library`; guest content is migrated when a guest registers or signs into an account.
- Text-based file attachments (.txt, .md, .csv, .json, .html, .xml, .log), limited to 2 MB in the browser UI.
- Opt-in live browser-tab observation through the shared DIAMOND engine. The browser's required permission picker must be used; live mode analyzes changed frames at up to one per 10 seconds, reports only new changes, and shares no audio.
- Responsive sidebar, conversation search, and appearance setting.

## Account providers

Guest chat is available without D1-backed account state. Signed-in members get persistent conversations, memories, and profile pictures.

Configure these Cloudflare Pages environment variables and register the matching callback URLs to enable providers:

- Google: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`; callback `/api/auth/google`
- Apple: `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`; callback `/api/auth/apple`
- Phone SMS: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`
- GitHub coding: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_TOKEN_ENCRYPTION_KEY`; callback `/api/auth/github`

DIAMOND ID and email/password remain available through the existing account endpoints.

The GitHub coding panel drafts changes only for member-selected file paths in a selected repository and branch. Users review the current and proposed content and explicitly approve before DIAMOND creates a commit. Commits use the connected account's GitHub permissions and never force-push. GitHub OAuth requires the `repo` and `read:user` scopes; `repo` is broad and lets the OAuth app access repositories available to the connected account, although DIAMOND's write flow only touches the selected repository, branch, and files. Access tokens are encrypted in D1 using a 32-byte key supplied as a Cloudflare secret. Generate that key outside the repository and never commit it.

## Limits / next work

- Workers AI free allocation is 10,000 Neurons per account per day; requests can fail after the allowance is exhausted.
- D1 account operations require available Cloudflare database capacity. Guest chat continues when D1 reads are exhausted; account creation, sign-in and saved memory need D1.
- GitHub access is limited by the connected OAuth account, GitHub API/model quotas, and explicit per-commit confirmation; the service cannot provide unlimited access or bypass provider permissions.
- The Library is a placeholder. PDF/image parsing and stronger per-user abuse controls remain future work.
- The supplied Golden Diamond Chat Bubble artwork is integrated into the DIAMOND icon treatment.

## Deployment

Cloudflare Pages project: `diamondchat`, connected to GitHub repository `jeffreygustave1/DIAMOND` on branch `main`. Wrangler configuration is in `wrangler.toml`.

## Staged DIAMOND Premium and ROYES

See [ROYES Premium staged release and activation checklist](ROYES-PREMIUM.md). No billing, voice provider, or worker host is activated by the staged code.
