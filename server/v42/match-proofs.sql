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

-- V46.5.2: preserve submitted evidence across retries/restarts; no balance/history reset.
ALTER TABLE legacy_v42_match_proofs ADD COLUMN IF NOT EXISTS submitted_trace jsonb;
ALTER TABLE legacy_v42_match_proofs ADD COLUMN IF NOT EXISTS submitted_at timestamptz;
ALTER TABLE legacy_v42_match_proofs ADD COLUMN IF NOT EXISTS verification_error text;
-- A receipt and its award are committed in the same transaction. Repair only
-- contradictory status on rows with an existing durable receipt, never mint again.
UPDATE legacy_v42_match_proofs SET status='finished' WHERE receipt IS NOT NULL AND status<>'finished';
CREATE INDEX IF NOT EXISTS legacy_v4652_pending_proofs ON legacy_v42_match_proofs(submitted_at) WHERE status='active' AND submitted_trace IS NOT NULL;

ALTER TABLE legacy_v42_match_proofs ADD COLUMN IF NOT EXISTS verified_result jsonb;
-- Keep rejected evidence for future investigation without awarding a claimed score.
ALTER TABLE legacy_v42_match_proofs DROP CONSTRAINT IF EXISTS legacy_v42_match_proofs_status_check;
ALTER TABLE legacy_v42_match_proofs ADD CONSTRAINT legacy_v42_match_proofs_status_check CHECK(status IN ('active','finished','abandoned','review'));

ALTER TABLE legacy_v42_match_proofs ADD COLUMN IF NOT EXISTS engine_version text;
ALTER TABLE legacy_v42_match_proofs ADD COLUMN IF NOT EXISTS recovery_attempted_at timestamptz;

-- V46.6.1: recovery scheduler and historical receipt audit, additive only.
CREATE INDEX IF NOT EXISTS legacy_v4661_recovery_order ON legacy_v42_match_proofs(recovery_attempted_at NULLS FIRST,submitted_at) WHERE status='active' AND submitted_trace IS NOT NULL;
