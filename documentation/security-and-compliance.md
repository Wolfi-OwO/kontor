# Security and compliance assessment

Not launch-ready until a `security` and a `legal` review has been done on the finished build; this file is the starting threat list.

## Threats and controls

| Risk | Control |
| --- | --- |
| Account takeover | Single-owner app. Argon2id password hash (fallback scrypt), mandatory TOTP later, login rate limit, session cookie `HttpOnly; Secure; SameSite=Lax`, server-side session table, rotation on login. |
| CSRF | SameSite cookie plus a double-submit token on every state-changing request. |
| SQL injection | Parameterised queries only; zod validates every body, query and param. |
| SSRF through the website analyser | Resolve the host first, refuse private, loopback and link-local ranges, cap redirects (3), size (2 MB) and time (10 s), only http/https. |
| OAuth token theft | Tokens encrypted at rest (AES-256-GCM), key from env, never sent to the frontend. |
| Prompt injection from scraped pages | Fetched text is passed to the model as data inside delimiters, model output is only ever stored as a draft or suggestion, the assistant has no tool that sends, issues or deletes. |
| Tampered invoices | Database trigger blocks UPDATE and DELETE on issued invoices and their lines; corrections are credit notes; every state change goes to `audit_log` (append-only, same trigger). |
| Secrets in the browser | Frontend only talks to `/api`; keys exist only in server env. |
| File uploads | Size and type allow-list, stored outside the web root, served through an authorised route. |
| Backups | Nightly encrypted `pg_dump`, restore rehearsal documented. |

## Outreach law (Austria)

Cold email to a business is advertising. Under TKG 2021 §174 prior consent is generally required for electronic mail used for advertising, and UWG applies on top. A public address on a website is not consent. Therefore:

- `outreach_allowed` is a per-lead decision with a stored basis (`consent`, `existing_customer`, `reply_to_inbound`, `postal_or_phone_only`, `none`). Default `none`. The send button for a first-contact email is disabled while the basis is `none`; the suggested channel becomes a phone call, a letter or the contact form of the site.
- Every outbound marketing mail carries sender identity and a working opt-out; a `suppression_list` is checked before any send, and an opt-out is permanent.
- Jurisdiction rules are rows in `jurisdiction_rules`, not code, so other countries can be configured. The shipped AT row must be verified by a lawyer before use.
- Lead data records `source`, `retrieved_at` and `lawful_basis`. Export and erase by person are implemented (GDPR Art. 15, 17); retention is a setting.

## Invoicing

Austrian invoices need (UStG §11): issuer and recipient name and address, UID where applicable, issue date, delivery or service date or period, description and quantity, net amount, tax rate and amount (or the exemption note), consecutive unique number. Over EUR 10,000 gross the recipient's UID is required. The Kleinunternehmer exemption (§6 Abs 1 Z 27) and reverse-charge notes are settings, not assumptions. The app refuses to issue while mandatory company fields are empty. Templates still need an accountant's review before the first real invoice.
