-- A proposal can be shared by a read-only link. Only the SHA-256 of the token is stored, so a database
-- dump or backup never contains a working link; the owner sees the link once, when it is created.
ALTER TABLE proposals
    ADD COLUMN share_token_hash text UNIQUE,
    ADD COLUMN share_created_at timestamptz;
