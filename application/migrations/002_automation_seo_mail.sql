-- Automation rules, SEO audit history and outreach drafts.

CREATE TABLE automation_rules (
    key         text PRIMARY KEY,
    name        text NOT NULL,
    description text NOT NULL,
    enabled     boolean NOT NULL DEFAULT false,   -- every rule starts off; the owner switches it on
    params      jsonb NOT NULL DEFAULT '{}',
    last_run_at timestamptz
);
INSERT INTO automation_rules (key, name, description, params) VALUES
    ('overdue_invoice_task', 'Chase overdue invoices', 'Creates a high-priority task for every invoice past its due date that has none yet.', '{}'),
    ('stale_proposal_task', 'Follow up quiet proposals', 'Creates a task when an approved or sent proposal got no answer for the given number of days.', '{"days": 5}'),
    ('idle_lead_task', 'Wake idle leads', 'Creates a task for an open lead that has not moved for the given number of days.', '{"days": 10}'),
    ('hot_lead_task', 'Flag hot leads', 'Creates a high-priority task for an early-stage lead whose score is at or above the threshold.', '{"minScore": 75}');

CREATE TABLE automation_runs (
    id       bigserial PRIMARY KEY,
    rule_key text NOT NULL REFERENCES automation_rules(key) ON DELETE CASCADE,
    at       timestamptz NOT NULL DEFAULT now(),
    created  integer NOT NULL,
    detail   jsonb NOT NULL DEFAULT '[]'
);

CREATE TABLE seo_audits (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    url         text NOT NULL,
    score       integer NOT NULL CHECK (score BETWEEN 0 AND 100),
    checks      jsonb NOT NULL,               -- every check with its pass/fail and the evidence
    facts       jsonb NOT NULL DEFAULT '{}',
    measured_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX seo_audits_url_idx ON seo_audits (url, measured_at DESC);

-- Outreach drafts. Nothing leaves the system from here without the approve step and the gate in the service.
CREATE TABLE email_drafts (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id        uuid REFERENCES leads(id) ON DELETE SET NULL,
    to_email       text NOT NULL,
    subject        text NOT NULL,
    body           text NOT NULL,
    status         text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'sent', 'blocked')),
    block_reason   text,
    gmail_draft_id text,
    created_at     timestamptz NOT NULL DEFAULT now(),
    approved_at    timestamptz,
    sent_at        timestamptz
);
