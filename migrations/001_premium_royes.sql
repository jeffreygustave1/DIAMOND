-- Apply deliberately to the correct staging database first. Never run automatically during chat.
CREATE TABLE IF NOT EXISTS premium_entitlements (
  user_id TEXT PRIMARY KEY NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active','inactive','revoked')),
  valid_until TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_subscription_id TEXT UNIQUE,
  updated_at TEXT NOT NULL,
  last_event_created INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS royes_tasks (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  repo TEXT NOT NULL,
  branch TEXT NOT NULL,
  goal TEXT NOT NULL,
  paths_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('queued','running','review','committing','committed','failed','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  lease_token TEXT,
  lease_expires_at TEXT,
  proposal_id TEXT UNIQUE,
  test_status TEXT NOT NULL DEFAULT 'unavailable' CHECK(test_status IN ('unavailable','failed','passed')),
  test_digest TEXT,
  test_summary TEXT,
  commit_sha TEXT,
  commit_url TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS royes_tasks_owner_created ON royes_tasks(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS royes_tasks_owner_status ON royes_tasks(user_id,status);
CREATE INDEX IF NOT EXISTS royes_tasks_claim ON royes_tasks(status,created_at);

-- Sandbox billing mapping: no customer details or payment credentials stored in the browser.
CREATE TABLE IF NOT EXISTS premium_checkout_intents (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  price_id TEXT NOT NULL,
  session_id TEXT UNIQUE,
  provider_subscription_id TEXT UNIQUE,
  state TEXT NOT NULL CHECK(state IN ('pending','complete','closed')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS premium_checkout_pending_user ON premium_checkout_intents(user_id) WHERE state='pending';
CREATE TABLE IF NOT EXISTS premium_stripe_events (
  id TEXT PRIMARY KEY NOT NULL,
  event_created INTEGER NOT NULL,
  processed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS royes_profiles (
  user_id TEXT PRIMARY KEY NOT NULL,
  hat TEXT NOT NULL DEFAULT 'none' CHECK(hat IN ('none','cowboy','fedora','cap')),
  glasses TEXT NOT NULL DEFAULT 'aviator' CHECK(glasses IN ('none','aviator','round','square')),
  earrings TEXT NOT NULL DEFAULT 'stud' CHECK(earrings IN ('none','stud','hoop','gold')),
  voice_preference TEXT NOT NULL DEFAULT 'default' CHECK(voice_preference IN ('default','personal')),
  assistant_name TEXT NOT NULL DEFAULT 'ROYES' CHECK(length(assistant_name) BETWEEN 1 AND 32),
  pronouns TEXT NOT NULL DEFAULT 'she/her' CHECK(pronouns IN ('she/her','he/him','they/them')),
  overlay_x REAL NOT NULL DEFAULT 0.92 CHECK(overlay_x BETWEEN 0 AND 1),
  overlay_y REAL NOT NULL DEFAULT 0.82 CHECK(overlay_y BETWEEN 0 AND 1),
  overlay_minimized INTEGER NOT NULL DEFAULT 0 CHECK(overlay_minimized IN (0,1)),
  updated_at TEXT NOT NULL
);
