-- Sign-in with Google, Microsoft or GitHub. An identity is pinned by the provider's stable subject id, not by
-- the e-mail address, so a later change of the address at the provider cannot hand the account to someone else.
CREATE TABLE oauth_identities (
    provider      text NOT NULL CHECK (provider IN ('google', 'microsoft', 'github')),
    subject       text NOT NULL,
    user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email         text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    last_login_at timestamptz,
    PRIMARY KEY (provider, subject)
);
CREATE INDEX oauth_identities_user_idx ON oauth_identities (user_id);
