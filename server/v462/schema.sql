CREATE TABLE IF NOT EXISTS legacy_v462_picks (
 user_id uuid NOT NULL REFERENCES legacy_users(id) ON DELETE CASCADE,
 reward_id text NOT NULL, definition jsonb NOT NULL, offers jsonb NOT NULL,
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(), chosen jsonb,
 redeemed_at timestamptz, PRIMARY KEY(user_id,reward_id),
 CHECK ((chosen IS NULL) = (redeemed_at IS NULL))
);