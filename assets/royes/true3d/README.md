# Approved ROYCE private 3D runtime

Generic rendering code only: no model, portrait, or member data is part of this repository's public assets. The male ROYCE model is the existing owner-approved Meshy 6 Lite derivative (19 named bones, embedded color-atlas texture), not a new character. It has genuine head/torso/limb motion but a fused facial mesh; there is no realistic lip-sync, blink or separable eyewear/earrings yet. Original geometry by [Meshy](https://meshy.ai), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: adjusted cheek shape, reference-projected/baked texture, custom Blender armature, WebGL animation. Three.js v0.160.1 and supporting modules are MIT licensed; vendor LICENSE retained. No audio generation or real-world activities. Female ROYES remains a distinct character from the earlier staging work; this specific current Royce panel does not activate her assets or overwrite her member profile.

Approved deployment requires an existing private KV namespace bound to the current authenticated Pages API as `ROYES_MODEL_KV`. The operator must use the existing user-approved private Library bundle, never public file URLs or source control binary assets. Fixed reviewed values:

| Private key | Bytes | SHA-256 |
| --- | ---: | --- |
| Combined GLB (two fixed binary parts below) | 5132880 | 355721b380a009c0294f16b09756fb848592d75d05180700713faf3d9ebd63bb |
| royce-approved-portrait-v1.png | 1421968 | 7674891ccdb3184ba98cbafd65771beeb40801f0c56814ed76b301cd17d4f43f |

Store the raw GLB as exactly two binary values (not base64 text): `royce-hd-rig-v1.glb.part.000` bytes 0–2949119 (2,949,120 bytes), and `.part.001` bytes 2949120–5132879 (2,183,760 bytes). The endpoint requires both exact lengths and the combined pinned SHA-256. It does not probe alternate keys or decode caller-supplied strings.

No paid R2, subscription, or new entitlement is needed. If the private binding has not been configured and verified, the route returns a truthful unavailable response, and UI does not fabricate a character. The current Premium owner-grant query is the same as the current private Royce thread; it never trusts browser-provided ownership or entitlement. Responses are same-origin, non-cacheable, strictly format and content-hash pinned. Unauthorized callers do not access storage. Recheck active session and grant after reading storage.
