-- Additive ownership registry. Existing club/card IDs remain unchanged.
CREATE TABLE IF NOT EXISTS legacy_v42_instances (
 instance_id uuid PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES legacy_users(id),
 card_id text NOT NULL,
 player_id text NOT NULL,
 tradeable boolean NOT NULL,
 retired_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX IF NOT EXISTS legacy_v42_owned_card ON legacy_v42_instances(owner_id,card_id) WHERE retired_at IS NULL;
CREATE INDEX IF NOT EXISTS legacy_v42_instance_owner ON legacy_v42_instances(owner_id) WHERE retired_at IS NULL;
CREATE TABLE IF NOT EXISTS legacy_v42_initialized (
 user_id uuid PRIMARY KEY REFERENCES legacy_users(id),
 initialized_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
