# Deployment checklist, Kontor (audit 2026-12-16)

Scope: single-owner app (documentation/security-and-compliance.md). There is no customer isolation to test because there are no customer accounts; if the owner wants to sell it as a multi-customer product that is a separate project (DECISIONS D-011).

## Audited and fine
- Every route except login and logout sits behind requireAuth (60 route registrations read, 2 without it). State-changing requests also need the CSRF token that belongs to the server-side session.
- Cookie is HttpOnly, SameSite=Lax, Secure in production. helmet is on, JSON bodies capped at 256 kB.
- Dynamic UPDATE statements build column names from keys, but every body goes through a strict zod schema first, so only listed columns are reachable. Values are always bound parameters.
- npm audit (production dependencies): 0 vulnerabilities. API tests: 87 pass.
- Login limit: 10 attempts per 15 minutes. Found and fixed: behind Caddy every visitor shared one address, so one bucket for everybody. trust proxy is now set in production; verified by sending 12 attempts from 12 addresses (all 401) and 12 from one (429 from the 11th).

## Must be done before the public deploy (owner)
1. Change the owner password that appeared in an earlier chat.
2. Second factor: the security doc says "mandatory TOTP later". For an internet-facing app that holds customer and invoice data this should be built before launch (not started; ask for the go).
3. Tax adviser reviews the invoice template (DEPLOYMENT is declined until then).
4. Approve the exact deploy command (the deploy user has no sudo; compose is not copied by the deploy, see memory metrion-demo-and-launch).

## Open, not blocking
- Unused tables email_drafts, seo_audits, integrations.config: DROP needs the owner's approval.
- leads.lawful_basis value postal_or_phone_only is wrong for phone since TKG §174(1) (D-009); renaming needs a migration with a CHECK change.
- Backups: Postgres dump schedule and a tested restore are not written down for this app.
- Error monitoring and a public status entry: none yet.
- Frontend sweep at 360 to 3840 px is documented as done for v0.3.x; repeat after the next UI change.

## Releasing and deploying (changed 2026-12-17)
- Publishing a GitHub release runs the Release workflow: tests, then builds and pushes `ghcr.io/wolfi-owo/kontor:<tag>`. It does not touch production.
- Production changes only when the owner starts the Deploy workflow: `gh workflow run deploy.yml -f tag=vX.Y.Z` (or Actions > Deploy > Run workflow). The VPS script rolls back by itself if `/readyz` fails.
- Rolling back by hand: run Deploy again with an older tag.
- Why not a required-reviewers rule: the manual trigger of the Deploy workflow is the gate; a second reviewer would only add a step for a one-person project.
- The repository is public since 2026-12-18 (history was rewritten first to remove real business names from two old commits). `main` is protected by the ruleset "protect main": no deletion, no force-push, changes only through a pull request, and the checks test, Container scan, Dependency scan and Secret scan must pass. The repository admin can bypass the rule only by merging a pull request.
- The Security workflow (gitleaks on the working tree, Trivy on the lockfile and on the built image) and Dependabot (npm, Actions, Docker) run on every push and weekly. CodeQL needs Advanced Security on a private repo and is not enabled.
