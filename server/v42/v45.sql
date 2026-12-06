CREATE TABLE IF NOT EXISTS legacy_v45_friendly_rewards (
 user_id uuid NOT NULL REFERENCES legacy_users(id) ON DELETE CASCADE,
 match_id uuid NOT NULL,
 opponent_id uuid REFERENCES legacy_users(id) ON DELETE SET NULL,
 day date NOT NULL,
 PRIMARY KEY(user_id,match_id)
);
CREATE INDEX IF NOT EXISTS legacy_v45_friendly_day ON legacy_v45_friendly_rewards(user_id,day);
ALTER TABLE legacy_v40_matches ADD COLUMN IF NOT EXISTS economy_receipt jsonb;
