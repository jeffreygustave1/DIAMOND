-- Apply only to an isolated staging database before enabling SUPPORT_WIDGET_ENABLED.
CREATE TABLE IF NOT EXISTS support_sites (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, origin TEXT NOT NULL, name TEXT NOT NULL,
 theme TEXT NOT NULL, faq TEXT NOT NULL, access TEXT NOT NULL DEFAULT 'public', public_key TEXT, escalation TEXT NOT NULL DEFAULT '', placement TEXT NOT NULL DEFAULT 'bottom-right', mount_id TEXT NOT NULL DEFAULT '', challenge TEXT NOT NULL, challenge_expires TEXT NOT NULL,
 verified INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
 UNIQUE(owner_id,origin)
);
CREATE INDEX IF NOT EXISTS support_sites_owner ON support_sites(owner_id);
CREATE TABLE IF NOT EXISTS support_widget_quota (quota_key TEXT PRIMARY KEY,bucket TEXT NOT NULL,count INTEGER NOT NULL);
