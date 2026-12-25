-- Private Royce thread, separate from normal DiamondChat history. Access is
-- enforced by the verified DIAMOND subject and the existing Premium grant.
CREATE TABLE IF NOT EXISTS diamond_royce_threads (
  sub TEXT PRIMARY KEY NOT NULL CHECK(length(sub) BETWEEN 1 AND 256),
  revision INTEGER NOT NULL CHECK(revision > 0),
  turns_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
