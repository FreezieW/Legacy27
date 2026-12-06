-- Additive, separate cosmetic settings. Existing club/inventory state untouched.
CREATE TABLE IF NOT EXISTS legacy_v436_customization (
 user_id uuid PRIMARY KEY REFERENCES legacy_users(id) ON DELETE CASCADE,
 config jsonb NOT NULL,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
