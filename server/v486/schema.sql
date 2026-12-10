-- Additive ownership; independent of player inventory and transfer market.
CREATE TABLE IF NOT EXISTS legacy_v486_cosmetics (
 user_id uuid NOT NULL REFERENCES legacy_users(id) ON DELETE CASCADE,
 offer_id text NOT NULL CHECK(offer_id IN ('community-midnight','community-neon','community-street','griddy','take-the-l','waka-waka')),
 price integer NOT NULL CHECK((offer_id IN ('community-midnight','community-neon','community-street') AND price=5000) OR (offer_id IN ('griddy','take-the-l','waka-waka') AND price=7500)),
 acquired_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,offer_id)
);
