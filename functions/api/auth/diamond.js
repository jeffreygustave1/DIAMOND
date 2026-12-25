import { getSession, createAccountSession, sessionCookie, expiredSessionCookie, hashSecret } from "../_auth.js";
import { json, sameOrigin, passwordHash } from "./_shared.js";

const USERINFO_URL = "https://diamondcloud.pages.dev/identity/userinfo";
const ACCOUNT_VERIFIED = "https://diamondbot.pages.dev/claims/diamond_account_verified";
const DEVICE_VERIFIED = "https://diamondbot.pages.dev/claims/diamond_device_verified";
const DIAMOND_ID_CLAIM = "https://diamondbot.pages.dev/claims/diamond_id";

// A provider outage or exhausted database is not an invalid credential.
function temporaryIdentityFailure(message = "DIAMOND sign-in is temporarily unavailable. Please try again later.") {
  return json({ error: message }, 503);
}
function isDailyD1Limit(error) {
  const detail = String(error?.message || error);
  return /D1_ERROR.*(?:daily row read limit|free tier daily|daily.*quota)|exceeded.*(?:daily )?row read limit/i.test(detail);
}
function accountCapacityFailure() {
  const now = new Date();
  const retryAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  return json(
    { error: "DIAMOND account storage has reached its daily capacity. Please try again after midnight UTC.", retryAt: retryAt.toISOString() },
    503, { "retry-after": String(Math.max(1, Math.ceil((retryAt - now) / 1000))) },
  );
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "Request origin could not be verified." }, 403);
  if (!env.DB) return json({ error: "Account storage is unavailable." }, 503);

  try {
    const body = await request.json();
    const accessToken = String(body.accessToken || "");
    if (!/^[A-Za-z0-9_-]{24,256}$/.test(accessToken)) return json({ error: "A valid DIAMOND access token is required." }, 400);

    let profile;
    try {
      const profileResponse = await fetch(USERINFO_URL, {
        headers: { authorization: `Bearer ${accessToken}` },
        cf: { cacheTtl: 0 },
        redirect: "manual",
      });
      if (profileResponse.status === 429 || profileResponse.status >= 500) return temporaryIdentityFailure();
      if (!profileResponse.ok) return json({ error: "DIAMOND could not verify this account. Please sign in again." }, 401);
      profile = await profileResponse.json();
      if (!profile || typeof profile !== "object" || Array.isArray(profile)) return temporaryIdentityFailure();
    } catch {
      return temporaryIdentityFailure();
    }
    const sub = typeof profile.sub === "string" && profile.sub.length <= 256 ? profile.sub : "";
    const rawId = profile[DIAMOND_ID_CLAIM] || profile.preferred_username;
    const diamondId = typeof rawId === "string" ? rawId : "";
    if (!sub || !/^[A-Za-z0-9._-]{3,32}$/.test(diamondId)) {
      return json({ error: "This DIAMOND account does not have a valid DIAMOND ID." }, 401);
    }

    for (const claim of [ACCOUNT_VERIFIED, DEVICE_VERIFIED]) {
      if (Object.hasOwn(profile, claim) && typeof profile[claim] !== "boolean") return json({error:"DIAMOND verification assertion is invalid."},401);
    }
    if (profile[DEVICE_VERIFIED] === true && Object.hasOwn(profile, ACCOUNT_VERIFIED) && profile[ACCOUNT_VERIFIED] !== true) return json({error:"DIAMOND verification assertions conflict."},401);
    if (profile[ACCOUNT_VERIFIED] !== true) {
      // Primary DIAMOND profile login remains possible, but do not create/link
      // a persistent AI account or migrate guest memory from an unverified
      // or pre-claim issuer token. Clear any previous privileged local session.
      const previous=await getSession(request,env);
      if (previous?.user_id) await env.DB.prepare("DELETE FROM guest_sessions WHERE token_hash=?").bind(previous.token_hash).run();
      return json({ok:true,authenticated:false,provider:"diamond",diamondId,accountVerified:false,deviceVerified:profile[DEVICE_VERIFIED]===true,memory:"temporary"},200,{"set-cookie":expiredSessionCookie()});
    }

    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS diamond_identity_links (
      sub TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL UNIQUE,
      diamond_id TEXT NOT NULL,
      linked_at TEXT NOT NULL
    )`).run();

    const oldSession = await getSession(request, env);
    const link = await env.DB.prepare("SELECT user_id, diamond_id FROM diamond_identity_links WHERE sub=?").bind(sub).first();
    if (link && oldSession?.user_id && oldSession.user_id !== link.user_id) {
      return json({ error: "This DIAMOND ID is already linked to a different DiamondChat account. Sign out of the current account before continuing." }, 409);
    }

    let userId = link?.user_id || oldSession?.user_id || "";
    if (!userId) {
      const syntheticEmail = `diamond-${(await hashSecret(sub)).slice(0, 48)}@identity.invalid`;
      const existingUser = await env.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE").bind(syntheticEmail).first();
      userId = existingUser?.id || crypto.randomUUID();
      if (!existingUser) {
        const randomPassword = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
        const derived = await passwordHash(randomPassword);
        const now = new Date().toISOString();
        await env.DB.prepare("INSERT INTO users (id,email,password_hash,password_salt,created_at,updated_at) VALUES (?,?,?,?,?,?)")
          .bind(userId, syntheticEmail, derived.hash, derived.salt, now, now).run();
      }
    }

    if (!link) {
      await env.DB.prepare("INSERT INTO diamond_identity_links (sub,user_id,diamond_id,linked_at) VALUES (?,?,?,?)")
        .bind(sub, userId, diamondId, new Date().toISOString()).run();
    } else if (link.diamond_id !== diamondId) {
      await env.DB.prepare("UPDATE diamond_identity_links SET diamond_id=? WHERE sub=?").bind(diamondId, sub).run();
    }

    if (oldSession && !oldSession.user_id) {
      await env.DB.batch([
        env.DB.prepare("UPDATE conversations SET owner_id=? WHERE owner_id=?").bind(userId, oldSession.owner_id),
        env.DB.prepare("UPDATE library_items SET owner_id=? WHERE owner_id=?").bind(userId, oldSession.owner_id),
        env.DB.prepare("DELETE FROM guest_sessions WHERE token_hash=?").bind(oldSession.token_hash),
      ]);
    } else if (oldSession) {
      await env.DB.prepare("DELETE FROM guest_sessions WHERE token_hash=?").bind(oldSession.token_hash).run();
    }

    const session = await createAccountSession(env, userId);
    return json({
      ok: true,
      authenticated: true,
      accountVerified: true,
      deviceVerified: profile[DEVICE_VERIFIED] === true,
      provider: "diamond",
      diamondId,
      name: String(profile.name || diamondId),
    }, 200, { "set-cookie": sessionCookie(session.token, 2592000) });
  } catch (error) {
    if (isDailyD1Limit(error)) return accountCapacityFailure();
    if (/unique|constraint/i.test(String(error?.message || error))) {
      return json({ error: "This DIAMOND ID or DiamondChat account is already linked elsewhere." }, 409);
    }
    return json({ error: "Could not connect this DIAMOND ID to DiamondChat. Please try again." }, 500);
  }
}
