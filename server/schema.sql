CREATE TABLE IF NOT EXISTS legacy_users (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  name_key text NOT NULL UNIQUE,
  salt text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS legacy_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES legacy_users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS legacy_sessions_expiry ON legacy_sessions(expires_at);
CREATE TABLE IF NOT EXISTS legacy_clubs (
  user_id uuid PRIMARY KEY REFERENCES legacy_users(id) ON DELETE CASCADE,
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  state jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS legacy_save_ops (
  user_id uuid NOT NULL REFERENCES legacy_users(id) ON DELETE CASCADE,
  operation_id uuid NOT NULL,
  request_hash text NOT NULL,
  revision bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, operation_id)
);
