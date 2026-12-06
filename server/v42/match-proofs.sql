CREATE TABLE IF NOT EXISTS legacy_v42_match_proofs (
 id uuid PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES legacy_users(id),
 mode text NOT NULL CHECK(mode IN ('squad','friendly')),
 seed bigint NOT NULL CHECK(seed BETWEEN 0 AND 4294967295),
 options jsonb NOT NULL,
 bench jsonb NOT NULL,
 battle jsonb,
 squad jsonb NOT NULL,
 started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '3 hours',
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','finished','abandoned')),
 receipt jsonb
);
CREATE UNIQUE INDEX IF NOT EXISTS legacy_v42_one_active_proof ON legacy_v42_match_proofs(user_id) WHERE status='active';
CREATE INDEX IF NOT EXISTS legacy_v42_match_owner ON legacy_v42_match_proofs(user_id,started_at DESC);
