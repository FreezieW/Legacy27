CREATE TABLE IF NOT EXISTS legacy_v46_seasons(id integer PRIMARY KEY, config jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS legacy_v46_progress(user_id uuid NOT NULL REFERENCES legacy_users(id) ON DELETE CASCADE, season_id integer NOT NULL REFERENCES legacy_v46_seasons(id), state jsonb NOT NULL, PRIMARY KEY(user_id,season_id));
