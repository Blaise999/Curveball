CREATE TABLE IF NOT EXISTS cb_cursor (scope text PRIMARY KEY, block bigint NOT NULL, hash text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS cb_events (scope text NOT NULL, block bigint NOT NULL, block_hash text NOT NULL, tx text NOT NULL, log_index integer NOT NULL, ts bigint NOT NULL, contract text NOT NULL, name text NOT NULL, args jsonb NOT NULL, PRIMARY KEY(scope,tx,log_index));
CREATE INDEX IF NOT EXISTS cb_events_period ON cb_events(scope,ts);
CREATE TABLE IF NOT EXISTS cb_challenges (nonce text PRIMARY KEY, address text NOT NULL, purpose text NOT NULL, message text NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS cb_free_entries (scope text NOT NULL, round bigint NOT NULL, address text NOT NULL, entered_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(scope,round,address));
CREATE TABLE IF NOT EXISTS cb_rate_limits (key text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS cb_snapshots(scope text NOT NULL, round bigint NOT NULL, data jsonb NOT NULL, hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(scope,round));

-- Wallet-authenticated social layer. Scope isolates each app origin and chain.
CREATE TABLE IF NOT EXISTS cb_members (
 scope text NOT NULL, address text NOT NULL, username text NOT NULL,
 display_name text NOT NULL, bio text NOT NULL DEFAULT '', role text NOT NULL DEFAULT 'Collector',
 avatar_seed text NOT NULL, avatar_url text NOT NULL DEFAULT '', cover integer NOT NULL DEFAULT 0,
 website text NOT NULL DEFAULT '', discoverable boolean NOT NULL DEFAULT true,
 show_activity boolean NOT NULL DEFAULT true, show_collection boolean NOT NULL DEFAULT true,
 message_policy text NOT NULL DEFAULT 'connections' CHECK(message_policy IN ('everyone','connections','nobody')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(scope,address), UNIQUE(scope,username), CHECK(username ~ '^[a-z0-9_]{3,24}$'),
 CHECK(role IN ('Collector','Creator','Trader','Builder')), CHECK(cover BETWEEN 0 AND 5)
);
CREATE TABLE IF NOT EXISTS cb_social_sessions (
 token_hash text PRIMARY KEY, scope text NOT NULL, address text NOT NULL,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cb_social_session_expiry ON cb_social_sessions(expires_at);
CREATE TABLE IF NOT EXISTS cb_connections (
 scope text NOT NULL, requester text NOT NULL, recipient text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted')),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(scope,requester,recipient),
 CHECK(requester <> recipient),
 FOREIGN KEY(scope,requester) REFERENCES cb_members(scope,address),
 FOREIGN KEY(scope,recipient) REFERENCES cb_members(scope,address)
);
CREATE UNIQUE INDEX IF NOT EXISTS cb_connection_pair ON cb_connections(scope,LEAST(requester,recipient),GREATEST(requester,recipient));
CREATE TABLE IF NOT EXISTS cb_blocks (
 scope text NOT NULL, blocker text NOT NULL, blocked text NOT NULL,
 PRIMARY KEY(scope,blocker,blocked), CHECK(blocker <> blocked),
 FOREIGN KEY(scope,blocker) REFERENCES cb_members(scope,address),
 FOREIGN KEY(scope,blocked) REFERENCES cb_members(scope,address)
);
CREATE TABLE IF NOT EXISTS cb_messages (
 id bigserial PRIMARY KEY, scope text NOT NULL, sender text NOT NULL, recipient text NOT NULL,
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz,
 FOREIGN KEY(scope,sender) REFERENCES cb_members(scope,address),
 FOREIGN KEY(scope,recipient) REFERENCES cb_members(scope,address), CHECK(sender <> recipient)
);
CREATE INDEX IF NOT EXISTS cb_message_inbox ON cb_messages(scope,recipient,id DESC);
CREATE INDEX IF NOT EXISTS cb_message_outbox ON cb_messages(scope,sender,id DESC);

-- Defense in depth for hosts that expose public-schema tables through a REST API.
-- No client policies: only the server's table-owning/service DB role can access these.
ALTER TABLE cb_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE cb_social_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cb_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE cb_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE cb_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE cb_challenges ENABLE ROW LEVEL SECURITY;

-- Persistent provider accounts; existing wallet profiles remain untouched.
CREATE TABLE IF NOT EXISTS cb_accounts(id uuid PRIMARY KEY,email text NOT NULL DEFAULT '',display_name text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS cb_account_sessions(token_hash text PRIMARY KEY,scope text NOT NULL,account_id uuid NOT NULL REFERENCES cb_accounts(id) ON DELETE CASCADE,expires_at timestamptz NOT NULL);
CREATE INDEX IF NOT EXISTS cb_account_session_expiry ON cb_account_sessions(expires_at);
CREATE TABLE IF NOT EXISTS cb_account_wallets(scope text NOT NULL,account_id uuid NOT NULL REFERENCES cb_accounts(id) ON DELETE CASCADE,address text NOT NULL CHECK(address ~ '^0x[a-f0-9]{40}$'),PRIMARY KEY(scope,account_id),UNIQUE(scope,address));
ALTER TABLE cb_challenges ADD COLUMN IF NOT EXISTS auth_account_id uuid;
ALTER TABLE cb_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cb_account_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cb_account_wallets ENABLE ROW LEVEL SECURITY;
