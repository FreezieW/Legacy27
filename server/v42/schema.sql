-- Staged migration; NOT loaded by production V41.
CREATE TABLE IF NOT EXISTS legacy_v42_auctions (
 id uuid PRIMARY KEY,
 seller uuid NOT NULL REFERENCES legacy_users(id),
 instance_id uuid NOT NULL,
 card_id text NOT NULL,
 card jsonb NOT NULL,
 player_id text NOT NULL,
 player_name text NOT NULL,
 quality text NOT NULL,
 kind text NOT NULL,
 position text NOT NULL,
 nation text NOT NULL,
 league text NOT NULL,
 club text NOT NULL,
 rating smallint NOT NULL CHECK(rating BETWEEN 1 AND 99),
 start_price bigint NOT NULL CHECK(start_price>0),
 buy_price bigint NOT NULL CHECK(buy_price>start_price),
 high_bid bigint NOT NULL DEFAULT 0 CHECK(high_bid>=0 AND high_bid<buy_price),
 high_bidder uuid REFERENCES legacy_users(id),
 bid_count integer NOT NULL DEFAULT 0,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','sold','expired','cancelled')),
 started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 ends_at timestamptz NOT NULL,
 settled_at timestamptz,
 buyer uuid REFERENCES legacy_users(id),
 sale_price bigint,
 seller_net bigint,
 sale_kind text CHECK(sale_kind IN ('buy','auction')),
 seller_hidden boolean NOT NULL DEFAULT false,
 CHECK((high_bidder IS NULL)=(high_bid=0)),
 CHECK(high_bidder IS DISTINCT FROM seller),
 CHECK(buyer IS DISTINCT FROM seller)
);
CREATE UNIQUE INDEX IF NOT EXISTS legacy_v42_active_instance ON legacy_v42_auctions(instance_id) WHERE status='active';
CREATE UNIQUE INDEX IF NOT EXISTS legacy_v42_active_card ON legacy_v42_auctions(seller,card_id) WHERE status='active';
CREATE INDEX IF NOT EXISTS legacy_v42_due ON legacy_v42_auctions(ends_at,id) WHERE status='active';
CREATE INDEX IF NOT EXISTS legacy_v42_price ON legacy_v42_auctions(buy_price,id) WHERE status='active';
CREATE INDEX IF NOT EXISTS legacy_v42_rating ON legacy_v42_auctions(rating,id) WHERE status='active';
CREATE INDEX IF NOT EXISTS legacy_v42_seller ON legacy_v42_auctions(seller,started_at DESC);
CREATE TABLE IF NOT EXISTS legacy_v42_candidates (
 user_id uuid NOT NULL REFERENCES legacy_users(id),
 auction_id uuid NOT NULL REFERENCES legacy_v42_auctions(id),
 watching boolean NOT NULL DEFAULT true,
 last_bid bigint NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id,auction_id)
);
CREATE INDEX IF NOT EXISTS legacy_v42_candidates_auction ON legacy_v42_candidates(auction_id);
CREATE TABLE IF NOT EXISTS legacy_v42_operations (
 user_id uuid NOT NULL REFERENCES legacy_users(id),
 operation_id uuid NOT NULL,
 request_hash text NOT NULL,
 response jsonb NOT NULL,
 PRIMARY KEY(user_id,operation_id)
);
CREATE TABLE IF NOT EXISTS legacy_v42_offline_purchases (
 user_id uuid NOT NULL REFERENCES legacy_users(id),
 cycle bigint NOT NULL,
 player_id text NOT NULL,
 instance_id uuid NOT NULL UNIQUE,
 price bigint NOT NULL,
 PRIMARY KEY(user_id,cycle,player_id)
);
CREATE TABLE IF NOT EXISTS legacy_v42_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 auction_id uuid REFERENCES legacy_v42_auctions(id),
 event text NOT NULL,
 price bigint NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS legacy_v435_sales ON legacy_v42_auctions(settled_at) WHERE status='sold';
