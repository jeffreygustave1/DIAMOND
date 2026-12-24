-- Apply only to an isolated staging database before enabling SUPPORT_WIDGET_ENABLED.
CREATE TABLE IF NOT EXISTS support_sites (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, origin TEXT NOT NULL, name TEXT NOT NULL,
 theme TEXT NOT NULL, faq TEXT NOT NULL, access TEXT NOT NULL DEFAULT 'public', public_key TEXT, escalation TEXT NOT NULL DEFAULT '', placement TEXT NOT NULL DEFAULT 'bottom-right', mount_id TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'support', context TEXT NOT NULL DEFAULT '', views TEXT NOT NULL DEFAULT '{}', stay_mounted INTEGER NOT NULL DEFAULT 0, share_view INTEGER NOT NULL DEFAULT 0, watchdog_display TEXT NOT NULL DEFAULT 'inline' CHECK(watchdog_display IN ('icon','inline','stacked')), challenge TEXT NOT NULL, challenge_expires TEXT NOT NULL,
 verified INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
 UNIQUE(owner_id,origin,kind)
);
CREATE INDEX IF NOT EXISTS support_sites_owner ON support_sites(owner_id);
CREATE TABLE IF NOT EXISTS support_widget_quota (quota_key TEXT PRIMARY KEY,bucket TEXT NOT NULL,count INTEGER NOT NULL);
