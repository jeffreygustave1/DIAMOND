-- Apply once to DiamondChat's production D1 DB via an authorized administrator.
-- Grant rows are private data; never commit real DIAMOND subjects to source control.
CREATE TABLE IF NOT EXISTS diamond_owner_premium_grants (
  sub TEXT PRIMARY KEY NOT NULL CHECK(length(sub) BETWEEN 1 AND 256),
  granted_at TEXT NOT NULL
);
-- Insert a single verified owner subject using a bound parameter and an explicit
-- administrator action. A linked subject can be revoked by deleting its row.
