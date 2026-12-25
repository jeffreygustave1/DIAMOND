# DIAMOND voice capability contract (staged)

One account, one shared DIAMOND AI service and one command schema; operating
systems only supply invocation and microphone access. Guest sessions must never
activate hands-free listening. A local switch, account label, cached cookie or
client assertion is not membership proof. The server must verify the actual
native session on every AI request and enforce entitlement and action scope.

| Environment | Supported invocation design | Locked/hidden behavior |
|---|---|---|
| Installed PWA | Explicit opt-in foreground microphone and local wake handling after verified member sign-in | Stop when hidden, closed, signed out or permission revoked |
| iOS/iPadOS native | Siri App Intents plus opt-in foreground Speech framework | Siri invokes system-authorized intents; member questions require local unlock and verified server session; no perpetual custom hotword |
| Android native | Foreground speech, or a user-selected default assistant on supported hardware via VoiceInteractionService | Default assistant hotword is a separately reviewed hardware/OS capability; microphone foreground service requires explicit visible launch, permission and persistent notification. No boot/hidden-mic starts |
| Windows/macOS/Linux | Installable, user-opt-in local listener with visible tray state and immediate disable | Awake device only, subject to OS microphone permission, lock policy and session state |
| Unknown/non-installed | Existing typed chat | No microphone or background capability |

`voice-command-v1.schema.json` defines the common read-only question envelope.
It deliberately excludes credentials, member IDs, entitlement assertions,
action requests and platform-specific prompts. OS clients normalize only the
invocation type, locale and bounded question. It is a proposed contract, not
an active API. The eventual shared endpoint independently authenticates the
member via its scoped access token and applies the same DiamondChat engine.

The iOS foundation intentionally refuses all member AI requests until native
Identity exchange is implemented. The debug-only local-time shortcut is a
device demonstration, not member AI. The Android source is an eligibility
probe and no recording or role request is registered. For all platforms the
shared gate is advisory; it cannot grant account access.

## Required native Identity integration
1. Registered public native OAuth client with Authorization Code + PKCE
   (S256), nonce/state and exact redirect URI; use the system browser, not a
   password-collecting WebView or copied web HttpOnly cookie.
2. Server-issued short-lived, audience-scoped member access token, verified
   against the real issuer and expiry; use Keychain/Keystore/OS secure store,
   never source code, logs, preferences or query strings. Revoke on sign-out.
   iOS Siri member requests require local device authentication.
3. Add a scoped native question endpoint to the central DiamondChat service.
   This read-only intent must not invoke saved-memory writes, coding,
   communications, payments, file mutations, or elevated tools. Return a
   truthful sign-in/unavailable error if verification or service fails.
4. Foreground listener stops immediately on leaving active UI, permission
   revocation, sign-out, explicit stop, interruption and device lock; native
   background modes require separate OS review and exact member permission.
5. Verify account isolation, token rotation/revocation, denial for guests,
   OS permission denial/revocation, locked and unlocked real devices,
   interruption/phone calls, and absence of recordings/background processes
   after disable. No claims of universal locked-screen support.

Official platform documentation:
- [Apple App Intents](https://developer.apple.com/documentation/appintents/getting-started-with-the-app-intents-framework)
- [Apple local-device authentication](https://developer.apple.com/documentation/appintents/intentauthenticationpolicy/requireslocaldeviceauthentication)
- [Apple speech recognition](https://developer.apple.com/documentation/speech/recognizing-speech-in-live-audio)
- [Apple App Review 2.5.4](https://developer.apple.com/app-store/review/guidelines/)
- [Android VoiceInteractionService](https://developer.android.com/reference/android/service/voice/VoiceInteractionService)
- [Android background/foreground-service restrictions](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start)

No App Store submission, Apple/Google developer enrollment, production API
changes, or recording are included in this staging commit.
