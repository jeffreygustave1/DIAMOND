-- Preview-only until reviewed and tested. Apply once to the selected isolated DB.
CREATE TABLE IF NOT EXISTS connector_connections(
 user_id TEXT NOT NULL,
 provider TEXT NOT NULL CHECK(provider='meshy'),
 encrypted_token TEXT NOT NULL,
 connected_at TEXT NOT NULL,
 PRIMARY KEY(user_id,provider)
);
