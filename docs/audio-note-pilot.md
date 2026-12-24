# Audio-note pilot (disabled by default)

This pilot records only after explicit permission and a human action. A local preview must be heard/reviewed before "Transcribe note" sends the recording to Cloudflare-hosted Whisper. It never sends chat automatically; transcript goes into the draft, and the member must review and Send. No raw audio is intentionally persisted or logged by DiamondChat. See [Cloudflare's data policy](https://developers.cloudflare.com/workers-ai/platform/data-usage/) for provider exceptions. No audio is retained as a playable sent message.

Do not set DIAMOND_AUDIO_NOTES_ENABLED until:
- Billing confirms the account is Workers Free (no paid overages) or an approved budget guard has been configured.
- Existing AI daily capacity and sharing with DiamondChat are checked. Whisper turbo is normally 46.63 neurons/minute (10,000 daily shared free neurons). The pilot independently reserves at most 40 short clips globally/day, 5 per verified member, before inference; it does not measure other services' usage.
- Apply additive migration manually, after review, to production D1 only when quota is restored. Never apply to production from preview.
- Verify actual iPhone Safari permission/record/playback/decoding and supported desktop browsers, using consenting test audio, plus a fail-closed session and quota test.
 
No provider calls were performed during implementation tests. Preview must leave the flag absent. Guests remain able to use browser dictation, not server audio notes.
