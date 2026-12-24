# Diamond Watchdog — canonical workspace diagnostics

This is the DiamondChat-owned, versioned client SDK for Diamond Watchdog. The original animated diamond is preserved in `diamond-watchdog.gif` (the exact existing DiamondLounge asset). The sidebar launcher follows Library and opens the member workspace.

**What is real:** opted-in, bounded diagnostics in one browser tab; local JavaScript/unhandled-rejection event types, resource categories, same-origin failed HTTP/network outcomes, one-shot HEAD check of this origin's public root, page-load timing, copy/download and a reviewable DiamondChat prompt. Nothing is uploaded when collecting diagnostics. The prompt is never sent automatically. The workspace adapter uses DiamondChat's existing authenticated member state. The client SDK exposes no account data and has no server write or login endpoint.

**What this does not do:** read another person's logs, evaluate arbitrary URLs server-side, inspect private infrastructure, scan websites, monitor while a tab is closed, schedule recurring checks or promise site health. A clean report is not proof that a website is healthy. Redirect, CORS, unsupported HEAD and connectivity errors may limit the one-shot check. The health request uses the fixed local origin root with credentials omitted and redirects disabled.

Report contents are constrained to safe types, event timestamps, bounded status codes/durations and resource categories: no request bodies, account IDs, URLs/paths, queries, headers, DOM text, cookies, or raw exception messages are collected. Reports are not persisted to disk or localStorage, and account sign-out or page exit clears this session. Hosts opting into the SDK must call `syncEligibility()` when their verified session changes.

## Integration on an owned website

Use the same canonical script, not a fork. Load it after the host's existing session verifier. The `isMember` callback must reflect the host's server-verified session; it is not an identity token and does not authorize remote actions. The component defaults denied unless explicitly given eligibility. The script only gives browser-session diagnostics for the page it runs on. It does not contact the DIAMOND database.

```html
<button id="my-watchdog" type="button">DIAMOND WATCHDOG</button>
<script src="https://diamondchat.pages.dev/diamond-watchdog.js"></script>
<script>
  // hostSession must be established by your existing backend authentication.
  const monitor = DiamondWatchdog.mount({
    launchButton: document.getElementById("my-watchdog"),
    isMember: () => hostSession.authenticated === true,
    onSignIn: () => openHostSignIn()
    // Optional onReviewReport(report) can stage a draft for user review.
    // Never send this report automatically.
  });
  // Invoke monitor.syncEligibility() from your established session-change hook.
</script>
```

This setup must be added by the owner of a website; no cross-origin visitor injection is offered. Loading the canonical script makes subsequent bug fixes/release updates available on the next page load (no-store caching, public script and logo). The public manifest and DiamondChat version endpoint advertise this interface. Existing Lounge-specific support and diagnostic functionality are not replaced automatically; that integration requires its existing member-state hook and testing because its old Watchdog has additional local support-report behavior.
