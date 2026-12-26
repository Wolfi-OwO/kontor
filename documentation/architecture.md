# Kontor: architecture

## Audit of the existing ecosystem (2026-12-13)

| Item | Finding |
| --- | --- |
| Portfolio | `portfolio-webpage` v7.x, React 19, Vite 8, Tailwind 3, react-intl, Express 5, MongoDB Atlas, WebAuthn passkeys for admin, Azure Functions jobs. |
| Identity | "I make software that does what it says." Schibsted Grotesk (UI) and JetBrains Mono (figures), Newsreader (serif accents). Tokens `--bg --surface --surface-2 --text --muted --line --accent --on-accent --live`, dark and light, palette picker with contrast steps (`appearance.css`). |
| Hosting | Contabo VPS, Docker, Caddy as the only reverse proxy, blue-green deploys, forced-command CI keys, images built in GitHub Actions, never on the VPS. Hostnames under `woofi-developments.at`. |
| Closest reusable stack | `burrow`: npm workspaces, TypeScript, Express + `pg` + `zod`, React 19 + Vite, Postgres. |
| Reuse | Design tokens and palette picker, CI skeleton, deploy/Caddy conventions, passkey approach. |
| Not reused | MongoDB (relational money data needs transactions and constraints), the portfolio's Express 5 server (the OS must be able to fail without touching the public site). |

## Decision: standalone app, separate repo

The portfolio stays untouched. The OS is its own repo, its own container and database, served from a subdomain (`business.woofi-developments.at`, configurable). It shares the visual language, not the code. Reason: a CRM with invoices and OAuth tokens has a different blast radius than a public brochure site.

## Stack

- `apps/api`: TypeScript, Express, `pg` (plain SQL, no ORM), `zod` validation, SQL migrations run by a small runner, `pg-boss` for background jobs (uses the same Postgres, no Redis).
- `apps/frontend`: React 19, Vite, React Router, Woofi tokens.
- `packages/shared`: money, VAT and invoice number logic, types shared by both sides.
- PostgreSQL 16. PDF: `pdfkit` (programmatic layout, no headless browser, deterministic, fonts embedded).
- AI: provider interface with `ollama` (default, local) and `anthropic` (only if a key is configured). The AI never computes amounts.
- Tests: `vitest` against a real Postgres container.

Layout follows the user's conventions: layer-first flat folders in `apps/api/src` (`models`, `repository`, `services`, `handlers`, `routes`, `middlewares`, `lib`), one startup file `server.ts`, config read in exactly one place.

## Boundaries that matter

1. **Draft → approved → issued.** Every outward artifact (email, proposal, invoice) is a row with a status. Nothing leaves the system from a draft; sending is a separate user action recorded in the audit log.
2. **Money is integer cents** with a deterministic calculator in `packages/shared`. Issued invoices are immutable (enforced by a database trigger); corrections are credit notes.
3. **Evidence over claims.** Website findings store the measured value, the URL and the retrieval time. A finding without evidence cannot be saved.
4. **Integrations are optional.** Each has a connection state; the app is fully usable with all of them disconnected.

## Deployment

Docker Compose (api, frontend static via Caddy, postgres, optional ollama). Same blue-green and CI shape as the other stacks (`ci-cd-skeleton`). Backups: nightly `pg_dump` to the existing Backblaze/Contabo bucket, restore rehearsal documented.

## Machine access (`/api/agent`)

Scheduled runs and the laptop briefing authenticate with a bearer token, never a session. Tokens are made with
`scripts/agent-token.ts create <name> <scopes>` inside the app container, stored only as a hash and revoked by name.
Scopes cover reading and adding leads, adding tasks and writing or reading reports. There is no scope for delete,
invoices, proposals or settings. Runs may add at most five leads a night. Reports hold short summaries and links,
never mail bodies, and are purged after 90 days (database backups expire on their own schedule).

