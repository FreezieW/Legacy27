-- V40 additive schema; never modifies or deletes V39 rows.
CREATE TABLE IF NOT EXISTS legacy_v40_profiles (
 user_id uuid PRIMARY KEY REFERENCES legacy_users(id),
 progress jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS legacy_v40_weeks (
 user_id uuid NOT NULL REFERENCES legacy_users(id),
 week_key date NOT NULL,
 progress jsonb NOT NULL,
 PRIMARY KEY(user_id,week_key)
);
CREATE TABLE IF NOT EXISTS legacy_v40_champions (
 user_id uuid NOT NULL REFERENCES legacy_users(id),
 weekend_key date NOT NULL,
 progress jsonb NOT NULL,
 PRIMARY KEY(user_id,weekend_key)
);
CREATE TABLE IF NOT EXISTS legacy_v40_matches (
 id uuid PRIMARY KEY,
 mode text NOT NULL CHECK(mode IN ('rivals','playoffs','finals','friendly')),
 week_key date NOT NULL,
 weekend_key date NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','finished','abandoned')),
 score_home integer CHECK(score_home>=0),
 score_away integer CHECK(score_away>=0),
 winner uuid REFERENCES legacy_users(id),
 started_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz
);
CREATE TABLE IF NOT EXISTS legacy_v40_participants (
 match_id uuid NOT NULL REFERENCES legacy_v40_matches(id),
 user_id uuid NOT NULL REFERENCES legacy_users(id),
 side smallint NOT NULL CHECK(side IN (0,1)),
 active boolean NOT NULL DEFAULT true,
 PRIMARY KEY(match_id,user_id), UNIQUE(match_id,side)
);
CREATE UNIQUE INDEX IF NOT EXISTS legacy_v40_one_active_match ON legacy_v40_participants(user_id) WHERE active;
CREATE INDEX IF NOT EXISTS legacy_v40_recent_matches ON legacy_v40_participants(user_id,match_id);
CREATE TABLE IF NOT EXISTS legacy_v40_reward_grants (
 user_id uuid NOT NULL REFERENCES legacy_users(id),
 kind text NOT NULL CHECK(kind IN ('rivals','playoffs','finals')),
 period_key date NOT NULL,
 tier text NOT NULL,
 coins integer NOT NULL CHECK(coins>=0),
 created_at timestamptz NOT NULL DEFAULT now(),
 claimed_at timestamptz,
 PRIMARY KEY(user_id,kind,period_key)
);
CREATE TABLE IF NOT EXISTS legacy_v40_friends (
 user_low uuid NOT NULL REFERENCES legacy_users(id),
 user_high uuid NOT NULL REFERENCES legacy_users(id),
 requester uuid NOT NULL REFERENCES legacy_users(id),
 state text NOT NULL CHECK(state IN ('pending','accepted')),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(user_low<user_high), CHECK(requester IN(user_low,user_high)),
 PRIMARY KEY(user_low,user_high)
);
CREATE INDEX IF NOT EXISTS legacy_v40_friends_high ON legacy_v40_friends(user_high);
CREATE TABLE IF NOT EXISTS legacy_v40_invites (
 id uuid PRIMARY KEY,
 sender uuid NOT NULL REFERENCES legacy_users(id),
 recipient uuid NOT NULL REFERENCES legacy_users(id),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','declined','cancelled','expired')),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 CHECK(sender<>recipient)
);
CREATE UNIQUE INDEX IF NOT EXISTS legacy_v40_one_pending_invite ON legacy_v40_invites(sender,recipient) WHERE state='pending';
CREATE INDEX IF NOT EXISTS legacy_v40_invites_recipient ON legacy_v40_invites(recipient,state);

ALTER TABLE legacy_v40_matches ADD COLUMN IF NOT EXISTS shootout_home integer CHECK(shootout_home>=0);
ALTER TABLE legacy_v40_matches ADD COLUMN IF NOT EXISTS shootout_away integer CHECK(shootout_away>=0);

-- V43.5: distinguish regular match goals from awarded forfeit scores; legacy results stay unknown.
ALTER TABLE legacy_v40_matches ADD COLUMN IF NOT EXISTS completion_kind text CHECK(completion_kind IN ('regular','forfeit','abandoned'));
CREATE INDEX IF NOT EXISTS legacy_v435_match_week ON legacy_v40_matches(week_key,id) WHERE status='finished' AND mode<>'friendly';

-- V46.5.3: null denotes historical reward policy; only new server-created matches are tagged.
ALTER TABLE legacy_v40_matches ADD COLUMN IF NOT EXISTS reward_version text;
