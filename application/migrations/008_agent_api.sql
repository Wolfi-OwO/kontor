-- Machine access for scheduled runs (CAOS-009). A token is shown once; only its hash is stored.
CREATE TABLE service_tokens (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name         text NOT NULL,
    token_hash   text NOT NULL UNIQUE,
    scopes       text[] NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz,
    revoked_at   timestamptz
);
CREATE UNIQUE INDEX service_tokens_live_name ON service_tokens (name) WHERE revoked_at IS NULL;

-- Briefings. This table is also the run log: every run writes a row, even an empty one.
CREATE TABLE agent_reports (
    id         bigserial PRIMARY KEY,
    kind       text NOT NULL CHECK (kind IN ('morning', 'midday', 'evening', 'research')),
    status     text NOT NULL CHECK (status IN ('ok', 'partial', 'failed')),
    note       text NOT NULL DEFAULT '',
    items      jsonb NOT NULL DEFAULT '[]',
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agent_reports_created_idx ON agent_reports (created_at);

-- What was already reported, so the same mail or issue is not shown twice.
CREATE TABLE agent_seen (
    section     text NOT NULL,
    external_id text NOT NULL,
    first_seen  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (section, external_id)
);
