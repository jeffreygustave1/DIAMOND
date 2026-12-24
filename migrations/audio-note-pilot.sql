CREATE TABLE IF NOT EXISTS audio_note_budget (day TEXT NOT NULL, scope TEXT NOT NULL, requests INTEGER NOT NULL CHECK(requests>0), PRIMARY KEY(day,scope));
