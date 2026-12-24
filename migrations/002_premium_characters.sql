-- Deliberately apply only after migration 001; production access stays disabled until verified.
CREATE TABLE IF NOT EXISTS royes_character_selection (
  user_id TEXT PRIMARY KEY NOT NULL,
  character TEXT NOT NULL CHECK(character IN ('royce','royes')),
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS royes_character_profiles (
  user_id TEXT NOT NULL,
  character TEXT NOT NULL CHECK(character IN ('royce','royes')),
  hat TEXT NOT NULL CHECK(hat IN ('none','cowboy','fedora','cap')),
  glasses TEXT NOT NULL CHECK(glasses IN ('none','aviator','round','square')),
  earrings TEXT NOT NULL CHECK(earrings IN ('none','stud','hoop','gold')),
  voice_preference TEXT NOT NULL CHECK(voice_preference IN ('default','personal')),
  assistant_name TEXT NOT NULL CHECK(length(assistant_name) BETWEEN 1 AND 32),
  pronouns TEXT NOT NULL CHECK(pronouns IN ('she/her','he/him','they/them')),
  overlay_x REAL NOT NULL CHECK(overlay_x BETWEEN 0 AND 1),
  overlay_y REAL NOT NULL CHECK(overlay_y BETWEEN 0 AND 1),
  overlay_minimized INTEGER NOT NULL CHECK(overlay_minimized IN (0,1)),
  updated_at TEXT NOT NULL,
  PRIMARY KEY(user_id,character)
);
-- Preserve legacy settings. An old explicitly named female default stays female;
-- all other legacy profiles retain their own preferences under the default male slot.
INSERT OR IGNORE INTO royes_character_profiles
(user_id,character,hat,glasses,earrings,voice_preference,assistant_name,pronouns,overlay_x,overlay_y,overlay_minimized,updated_at)
SELECT user_id,CASE WHEN assistant_name='ROYES' AND pronouns='she/her' THEN 'royes' ELSE 'royce' END,
hat,glasses,earrings,voice_preference,assistant_name,pronouns,overlay_x,overlay_y,overlay_minimized,updated_at FROM royes_profiles;
INSERT OR IGNORE INTO royes_character_selection(user_id,character,updated_at)
SELECT user_id,CASE WHEN assistant_name='ROYES' AND pronouns='she/her' THEN 'royes' ELSE 'royce' END,updated_at FROM royes_profiles;
