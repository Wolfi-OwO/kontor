-- Foundation: users, sessions, audit log, company settings, CRM core, invoicing core.
-- Money is stored as integer cents. Issued invoices are immutable (triggers at the bottom).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role          text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'viewer')),
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
    id         text PRIMARY KEY,                 -- sha256 of the cookie value, never the value itself
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf_token text NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

-- Append-only: see the trigger at the bottom.
CREATE TABLE audit_log (
    id          bigserial PRIMARY KEY,
    at          timestamptz NOT NULL DEFAULT now(),
    actor       text NOT NULL,                   -- user id, 'system' or 'ai'
    action      text NOT NULL,
    entity      text NOT NULL,
    entity_id   text,
    detail      jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX audit_entity_idx ON audit_log (entity, entity_id);

-- One row. Missing legal fields block invoice issuing; nothing is pre-filled.
CREATE TABLE company_settings (
    id                   boolean PRIMARY KEY DEFAULT true CHECK (id),
    legal_name           text,
    trade_name           text,
    street               text,
    postal_code          text,
    city                 text,
    country              text NOT NULL DEFAULT 'AT',
    email                text,
    phone                text,
    website              text,
    tax_number           text,
    vat_id               text,                   -- UID
    register_number      text,
    iban                 text,
    bic                  text,
    vat_regime           text NOT NULL DEFAULT 'unset'
                         CHECK (vat_regime IN ('unset', 'standard', 'small_business')),
    default_vat_rate_bp  integer NOT NULL DEFAULT 2000,   -- basis points: 2000 = 20 %
    payment_terms_days   integer NOT NULL DEFAULT 14,
    invoice_footer       text,
    outreach_default_basis text NOT NULL DEFAULT 'none',
    updated_at           timestamptz NOT NULL DEFAULT now()
);
INSERT INTO company_settings DEFAULT VALUES;

CREATE TABLE integrations (
    provider        text PRIMARY KEY,
    status          text NOT NULL DEFAULT 'disconnected' CHECK (status IN ('disconnected', 'connected', 'error')),
    token_encrypted bytea,                       -- AES-256-GCM, key from env
    scopes          text[] NOT NULL DEFAULT '{}',
    last_error      text,
    updated_at      timestamptz NOT NULL DEFAULT now()
);

-- CRM -----------------------------------------------------------------------

CREATE TABLE companies (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name         text NOT NULL,
    industry     text,
    street       text,
    postal_code  text,
    city         text,
    country      text NOT NULL DEFAULT 'AT',
    website      text,
    email        text,
    phone        text,
    vat_id       text,
    language     text NOT NULL DEFAULT 'de' CHECK (language IN ('de', 'de-AT', 'en', 'it', 'sl')),
    tags         text[] NOT NULL DEFAULT '{}',
    notes        text NOT NULL DEFAULT '',
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE contacts (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name       text NOT NULL,
    role       text,
    email      text,
    phone      text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE leads (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id         uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    stage              text NOT NULL DEFAULT 'discovered' CHECK (stage IN (
        'discovered', 'analyzed', 'qualified', 'contact_research', 'ready_for_outreach',
        'contacted', 'response_received', 'meeting_scheduled', 'proposal_sent',
        'negotiation', 'won', 'lost')),
    stage_position     double precision NOT NULL DEFAULT 0,   -- order inside a Kanban column
    score              integer CHECK (score BETWEEN 0 AND 100),
    score_override     integer CHECK (score_override BETWEEN 0 AND 100),
    score_explanation  jsonb NOT NULL DEFAULT '[]',
    source             text NOT NULL,                         -- 'manual', 'google_places', 'osm', 'inbound'
    source_ref         text,                                  -- e.g. place_id
    retrieved_at       timestamptz NOT NULL DEFAULT now(),
    lawful_basis       text NOT NULL DEFAULT 'none' CHECK (lawful_basis IN (
        'none', 'consent', 'existing_customer', 'reply_to_inbound', 'postal_or_phone_only')),
    lost_reason        text,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    UNIQUE (source, source_ref)
);
CREATE INDEX leads_stage_idx ON leads (stage, stage_position);

-- Every finding keeps its evidence and the time it was measured.
CREATE TABLE website_findings (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id     uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    url         text NOT NULL,
    category    text NOT NULL,
    severity    text NOT NULL CHECK (severity IN ('info', 'minor', 'major')),
    message     text NOT NULL,
    evidence    jsonb NOT NULL CHECK (evidence <> '{}'::jsonb),
    measured_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tasks (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title      text NOT NULL,
    lead_id    uuid REFERENCES leads(id) ON DELETE CASCADE,
    company_id uuid REFERENCES companies(id) ON DELETE CASCADE,
    project_id uuid,
    due_at     timestamptz,
    priority   text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
    done_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE suppression_list (
    email      text PRIMARY KEY,
    reason     text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Proposals and projects ----------------------------------------------------

CREATE TABLE proposals (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id       uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'sent', 'accepted', 'declined', 'expired')),
    language      text NOT NULL,
    title         text NOT NULL,
    body          jsonb NOT NULL DEFAULT '{}',
    total_net_cents bigint NOT NULL DEFAULT 0,
    valid_until   date,
    approved_at   timestamptz,
    sent_at       timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE projects (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id      uuid NOT NULL REFERENCES companies(id),
    proposal_id     uuid REFERENCES proposals(id),
    name            text NOT NULL,
    description     text NOT NULL DEFAULT '',
    status          text NOT NULL DEFAULT 'planned' CHECK (status IN (
        'planned', 'in_progress', 'waiting_for_customer', 'review', 'completed', 'cancelled')),
    agreed_net_cents bigint NOT NULL DEFAULT 0,
    starts_on       date,
    deadline        date,
    created_at      timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE tasks ADD FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;

CREATE TABLE time_entries (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    started_at timestamptz NOT NULL,
    minutes    integer NOT NULL CHECK (minutes > 0),
    note       text NOT NULL DEFAULT ''
);

-- Finance -------------------------------------------------------------------

-- Gapless per-year counters. Allocated inside the issuing transaction.
CREATE TABLE document_counters (
    kind   text NOT NULL,          -- 'invoice', 'credit_note', 'receipt'
    year   integer NOT NULL,
    last   integer NOT NULL DEFAULT 0,
    PRIMARY KEY (kind, year)
);

CREATE TABLE invoices (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id      uuid NOT NULL REFERENCES companies(id),
    project_id      uuid REFERENCES projects(id),
    kind            text NOT NULL DEFAULT 'invoice' CHECK (kind IN ('invoice', 'credit_note')),
    corrects_id     uuid REFERENCES invoices(id),
    status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'sent', 'partially_paid', 'paid', 'cancelled')),
    number          text UNIQUE,                         -- null until issued
    issue_date      date,
    service_from    date,
    service_to      date,
    due_date        date,
    vat_regime      text,                                -- snapshot at issue time
    exemption_note  text,
    recipient       jsonb NOT NULL DEFAULT '{}',         -- address snapshot at issue time
    seller          jsonb NOT NULL DEFAULT '{}',         -- company snapshot at issue time
    notes           text NOT NULL DEFAULT '',
    net_cents       bigint NOT NULL DEFAULT 0,
    vat_cents       bigint NOT NULL DEFAULT 0,
    gross_cents     bigint NOT NULL DEFAULT 0,
    issued_at       timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE invoice_lines (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id      uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    position        integer NOT NULL,
    description     text NOT NULL,
    quantity_milli  bigint NOT NULL CHECK (quantity_milli > 0),   -- 1.5 h = 1500
    unit_net_cents  bigint NOT NULL,
    vat_rate_bp     integer NOT NULL CHECK (vat_rate_bp >= 0),
    net_cents       bigint NOT NULL,
    vat_cents       bigint NOT NULL,
    UNIQUE (invoice_id, position)
);

CREATE TABLE payments (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id   uuid NOT NULL REFERENCES invoices(id),
    amount_cents bigint NOT NULL CHECK (amount_cents > 0),
    paid_on      date NOT NULL,
    method       text NOT NULL DEFAULT 'bank_transfer',
    reference    text,
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE receipts (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id uuid NOT NULL UNIQUE REFERENCES payments(id),
    number     text NOT NULL UNIQUE,
    issued_at  timestamptz NOT NULL DEFAULT now()
);

-- Immutability --------------------------------------------------------------

CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% on % is not allowed: the table is append-only', TG_OP, TG_TABLE_NAME;
END $$;

CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION forbid_change();

-- Once issued, only status and the issued/sent bookkeeping may change.
CREATE FUNCTION guard_issued_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.status <> 'draft' THEN
            RAISE EXCEPTION 'issued invoice % cannot be deleted; create a credit note', OLD.number;
        END IF;
        RETURN OLD;
    END IF;
    IF OLD.status <> 'draft' AND (
        NEW.number IS DISTINCT FROM OLD.number OR NEW.company_id <> OLD.company_id
        OR NEW.net_cents <> OLD.net_cents OR NEW.vat_cents <> OLD.vat_cents
        OR NEW.gross_cents <> OLD.gross_cents OR NEW.issue_date IS DISTINCT FROM OLD.issue_date
        OR NEW.recipient <> OLD.recipient OR NEW.seller <> OLD.seller
        OR NEW.kind <> OLD.kind OR NEW.service_from IS DISTINCT FROM OLD.service_from
        OR NEW.service_to IS DISTINCT FROM OLD.service_to
        OR NEW.due_date IS DISTINCT FROM OLD.due_date OR NEW.notes <> OLD.notes) THEN
        RAISE EXCEPTION 'issued invoice % is immutable', OLD.number;
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER invoices_guard BEFORE UPDATE OR DELETE ON invoices
    FOR EACH ROW EXECUTE FUNCTION guard_issued_invoice();

CREATE FUNCTION guard_issued_invoice_lines() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
    SELECT status INTO st FROM invoices WHERE id = COALESCE(OLD.invoice_id, NEW.invoice_id);
    IF st IS NOT NULL AND st <> 'draft' THEN
        RAISE EXCEPTION 'lines of an issued invoice are immutable';
    END IF;
    RETURN COALESCE(NEW, OLD);
END $$;

CREATE TRIGGER invoice_lines_guard BEFORE INSERT OR UPDATE OR DELETE ON invoice_lines
    FOR EACH ROW EXECUTE FUNCTION guard_issued_invoice_lines();
