# Android / other mobile foundation

VoiceEligibility.kt is a pure Kotlin eligibility adapter matching the shared
voice-capability.mjs contract. It enables no service on its own. An Android
application target is not yet registered. The OS must own default-assistant
selection and any supported hotword detector; ordinary apps cannot assert
that they hold that role. A future foreground microphone service must be
started only from visible, explicitly opted-in member UI, declare the
appropriate microphone service type and permissions, show a persistent
notification with Stop, and stop on sign-out, revoke, or lock policy.
There must be no startup receiver, hidden microphone or auto-start on boot.
Use the official Android documents linked in ../VOICE-CAPABILITIES.md.
