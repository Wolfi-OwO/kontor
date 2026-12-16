# Woofi Business OS

My private workspace for finding clients, writing proposals, running projects and issuing invoices. Everything that leaves the system (email, proposal, invoice) is a draft until I approve it.

Status: v0.3.0. Working end to end: sign-in, company settings, lead discovery from OpenStreetMap, a drag-and-drop pipeline, website analysis with evidence and an explained score, proposals written from the measured findings (editable draft, my own prices, approval, PDF), accepting a proposal creates a project with starter tasks, time tracking with the effective hourly rate and a draft invoice from hours, invoices with gapless Austrian numbering, payments, receipts, credit notes and PDFs (with a "Zahlen mit Code" QR), follow-ups with the measured reason for every flag, a dashboard computed from real rows, an audit log and activity feed, automations that only create tasks, an AI assistant that answers from your records, and an SEO assistant with fifteen measurable checks.

Marketing dashboard, Google Ads (read-only) and the Inbox (drafts, approve, confirmed send behind an outreach check, do-not-contact list) are fully built but **not yet tested against the real Google APIs**, because that needs your own Google credentials; the automated tests run against a fake Google. Until you connect, those pages say "not connected" and show only what your own records can show. Setup: `documentation/google-setup.md`. Proposals in Italian and Slovenian need a language model (`AI_PROVIDER`); the template writer covers German and English. Google Places search is only wired to its key check. See `documentation/roadmap.md`.

## Tech stack
TypeScript, Express 5, PostgreSQL 16 (plain SQL migrations), zod, pdfkit, React 19 + Vite, vitest. Run with tsx.

## Project structure
- `application/packages/shared`: integer money, VAT and number formatting.
- `application/apps/api`: layer-first (`routes`, `handlers`, `services`, `repository`, `middlewares`), one startup file `server.ts`.
- `documentation/`: architecture, integrations, security and compliance, roadmap.
- `wireframes/`, `mockups/`, `prototypes/`: frontend stages, in that order.

## Design rules
The interface follows these rules. They are checked against the rendered pages, not the source.
- One accent colour, one neutral family, the accent is the same everywhere. Light and dark themes, plus an accent picker.
- No gradients, glass, blobs or decorative shadows. Hierarchy comes from type size, weight and spacing, not from boxes around everything.
- Different information gets a different form: tables for records, a board for the pipeline, a bar chart for revenue. No repeated card grid.
- Schibsted Grotesk for text and JetBrains Mono for figures, the same pair as the portfolio. Numbers are tabular and right aligned.
- Real data only. An empty database shows empty states with the next action, never invented numbers, names or reviews.
- Pages for later phases say plainly that they are not built yet instead of showing fake content.
- Every control has hover, focus-visible, pressed, disabled and error states, and motion has a reduced-motion path.
- Layout is checked at 1440, 1024, 768, 390 and 360 px.

## Getting started
```
docker compose up -d                       # local Postgres on port 55440
cd application && npm install
docker exec woofi-business-os-postgres-1 psql -U bos -c "CREATE DATABASE bos_test"
npm run migrate
OWNER_EMAIL=me@example.com OWNER_PASSWORD='twelve+ characters' npm run create-owner -w @bos/api
npm run dev:api                            # API on :8080
npm run dev -w @bos/frontend               # UI on :5180, proxies /api
npm test
```
A throwaway demo with clearly fake data: create a database whose name contains `demo`, then `DATABASE_URL=postgres://bos:bos_local_only@localhost:55440/bos_demo npm run seed-demo -w @bos/api`. It signs in as `demo@woofi.test`. The seed refuses to run against any other database.

Production: `docker-compose.prod.yml` runs the app and its own Postgres. Set `POSTGRES_PASSWORD`, put TLS in front. Fill in Settings before issuing the first invoice, and have an accountant check the template.

## Security
Sessions are random tokens hashed in the database, CSRF header on every write, scrypt passwords, issued invoices and the audit log are immutable by database trigger. See `documentation/security-and-compliance.md`.
