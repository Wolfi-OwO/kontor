-- The profile picture each provider handed over at sign-in. Kept per identity so every linked provider has its own
-- picture; the account shows the one from the most recent sign-in. Bytes are stored here (a few tens of KB) so the
-- app never hot-links a provider URL, which would leak every page view to Google, Microsoft or GitHub.
ALTER TABLE oauth_identities
    ADD COLUMN avatar          bytea,
    ADD COLUMN avatar_type     text,
    ADD COLUMN avatar_saved_at timestamptz;
