-- Non-secret settings per integration (GA4 property, Search Console site, Ads customer id). Secrets stay in env or encrypted in token_encrypted.
ALTER TABLE integrations ADD COLUMN config jsonb NOT NULL DEFAULT '{}';
