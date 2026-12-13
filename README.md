# Woofi Business OS

My private workspace for finding clients, writing proposals, running projects and issuing invoices. Everything that leaves the system (email, proposal, invoice) is a draft until I approve it.

Status: phase 1, foundation. The API runs with auth, company settings, an audit log, a deterministic money library and a dashboard computed from real rows. The frontend stages (wireframes, mockups, prototype) are next.

## Tech stack
TypeScript, Express, PostgreSQL 16 (plain SQL migrations), zod, React 19 + Vite (planned), vitest.

## Project structure
- `application/packages/shared`: integer money, VAT and number formatting.
- `application/apps/api`: layer-first (`routes`, `handlers`, `services`, `repository`, `middlewares`), one startup file `server.ts`.
- `documentation/`: architecture, integrations, security and compliance, roadmap.
- `wireframes/`, `mockups/`, `prototypes/`: frontend stages, in that order.

## Getting started
```
docker compose up -d
cd application && npm install
docker exec woofi-business-os-postgres-1 psql -U bos -c "CREATE DATABASE bos_test"
npm run migrate
OWNER_EMAIL=me@example.com OWNER_PASSWORD='twelve+ characters' npm run create-owner -w @bos/api
npm run dev:api
npm test
```

## Security
Sessions are random tokens hashed in the database, CSRF header on every write, scrypt passwords, issued invoices and the audit log are immutable by database trigger. See `documentation/security-and-compliance.md`.
