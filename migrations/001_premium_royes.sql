-- Apply deliberately to the correct staging database first. Never run automatically during chat.
CREATE TABLE IF NOT EXISTS premium_entitlements (
  user_id TEXT PRIMARY KEY NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active','inactive','revoked')),
  valid_until TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_subscription_id TEXT UNIQUE,
  updated_at TEXT NOT NULL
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
  commit_sha TEXT,
  commit_url TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS royes_tasks_owner_created ON royes_tasks(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS royes_tasks_owner_status ON royes_tasks(user_id,status);
CREATE INDEX IF NOT EXISTS royes_tasks_claim ON royes_tasks(status,created_at);
