<div align="center">

# Kontor — Private Back Office

**Find local businesses, write the _offer_, run the project and send the invoice.**
One quiet place for a single owner: a lead pipeline, proposals that follow a website analysis, time tracking and Austrian invoices that cannot be edited after issue.

**[Try the live demo — kontor.woofi-developments.at/demo](https://kontor.woofi-developments.at/demo)** · fictional data, nothing is saved. The owner's instance sits behind sign-in at the same address.

[![CI](https://github.com/Wolfi-OwO/kontor/actions/workflows/ci.yml/badge.svg)](https://github.com/Wolfi-OwO/kontor/actions/workflows/ci.yml)
[![Security](https://github.com/Wolfi-OwO/kontor/actions/workflows/security.yml/badge.svg)](https://github.com/Wolfi-OwO/kontor/actions/workflows/security.yml)
[![Release](https://img.shields.io/github/v/release/Wolfi-OwO/kontor?label=release&color=blue)](https://github.com/Wolfi-OwO/kontor/releases/latest)
[![License: All rights reserved](https://img.shields.io/badge/License-All%20rights%20reserved-lightgrey.svg)](#license)
![Visitors](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/Wolfi-OwO/Wolfi-OwO/main/traffic/badges/kontor.json)

[![Contributor Covenant](https://img.shields.io/badge/Contributor%20Covenant-2.1-4baaaa.svg)](CODE_OF_CONDUCT.md)
[![Open issues](https://img.shields.io/github/issues/Wolfi-OwO/kontor)](https://github.com/Wolfi-OwO/kontor/issues)
[![Last commit](https://img.shields.io/github/last-commit/Wolfi-OwO/kontor)](https://github.com/Wolfi-OwO/kontor/commits/main)

![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646cff?logo=vite&logoColor=white)
![Node](https://img.shields.io/badge/Node-%E2%89%A522-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-single_image-2496ED?logo=docker&logoColor=white)

</div>

![Walkthrough of the demo with a visible mouse pointer: dashboard, pipeline, a lead, proposals, a new invoice and projects](docs/demo.gif)

[Watch as MP4 (1920x1200, 60 fps)](docs/demo.mp4)

</div>

Kontor was called Woofi Business OS until v0.4. It is built for a single owner, so there are no teams, roles or public registration. Nothing leaves the system (e-mail, proposal, invoice) without the owner approving it. Screenshots below show the fictional demo data, not real customers.

## Features

### Dashboard
![Dashboard with revenue, money, sales and delivery figures](docs/screenshots/dashboard.png)
- Every figure is computed from the records; nothing is typed in by hand.

### Pipeline
![Kanban pipeline with leads in stages from discovered to contacted](docs/screenshots/pipeline.png)
- Leads move between stages by drag and drop; every move is written to the audit log.
- Discovery searches OpenStreetMap for businesses in a town, with a mirror and a Nominatim fallback, and shows what it found, what is new and what has no website.
- First contact is a letter, not a call or an e-mail: unsolicited calls and mails need prior consent in Austria (§174 TKG).

### Proposals
![Proposal list with status, validity and net amount](docs/screenshots/proposals.png)
- A proposal is created from the website findings of a lead and stays a draft until approved.
- Proposals in Italian and Slovenian need a language model (`AI_PROVIDER`); the template writer covers German and English.

### Invoices
![Invoice list with open and paid amounts](docs/screenshots/invoices.png)
- Integer-cent money and Austrian VAT; an issued invoice and the audit log are immutable by database trigger.
- Payments and receipts are recorded against the invoice, never by editing it.

### Account menu
![Account menu with picture, e-mail, Light, Dark and Device theme, Settings and Sign out](docs/screenshots/account-menu.png)
- The picture from Google, Microsoft or GitHub is saved at sign-in; initials stand in until one exists.
- Theme follows the device or stays fixed on Light or Dark.

### Sign-in
![Sign-in page with a pitch panel and a demo button](docs/screenshots/login.png)
- Password, Google, Microsoft or GitHub (PKCE, restricted to an allowlist of e-mails).
- Six curated colour schemes in light and dark, applied before first paint so nothing flashes.

## Why it is built this way
- **One owner.** Every table design choice gets simpler without tenants; the viewer role exists only for the read-only demo.
- **Money as integers.** Amounts are whole cents, and `application/packages/shared` holds the only money and VAT code.
- **Immutable invoices.** Triggers, not application code, refuse updates after issue, so a bug cannot rewrite the books.
- **Deletes keep the books.** A lead with invoices or projects cannot be deleted, only marked Lost.
- **The demo has no backend.** `/demo` runs the interface from a bundled snapshot of fictional data, so it can never touch production data; writes are refused in the client layer and the snapshot is regenerated with `npm run demo-fixture -w @kontor/api`.

## Tech stack
TypeScript, Express 5, PostgreSQL 16 (plain SQL migrations), zod, pdfkit, React 19 + Vite, Radix (select, dialog), vitest. Run with tsx. Deployed as a container image to a VPS behind Caddy.

## Project structure
```
application/
  apps/api/          layer-first: routes, handlers, services, repository, middlewares
  apps/frontend/     React app, one stylesheet of design tokens
  packages/shared/   integer money, VAT and number formatting
documentation/       architecture, integrations, security and compliance, roadmap
docs/screenshots/    the images above
wireframes/ mockups/ prototypes/   earlier frontend stages
```

## Getting started
```
docker compose up -d                       # local Postgres on port 55440
cd application && npm install
docker exec kontor-postgres-1 psql -U bos -c "CREATE DATABASE bos_test"
npm run migrate
OWNER_EMAIL=me@example.com OWNER_PASSWORD='twelve+ characters' npm run create-owner -w @kontor/api
npm run dev:api                            # API on :8080
npm run dev -w @kontor/frontend               # UI on :5180, proxies /api
npm test
npm run e2e                                # browser flows against the public demo (E2E_URL=http://localhost:5180/demo for another instance)
```
A throwaway demo with clearly fake data: create a database whose name contains `demo`, then `DATABASE_URL=postgres://bos:bos_local_only@localhost:55440/bos_demo npm run seed-demo -w @kontor/api`. It signs in as `demo@woofi.test`. The seed refuses to run against any other database.

Production: `docker-compose.prod.yml` runs the app and its own Postgres. Set `POSTGRES_PASSWORD`, put TLS in front. Fill in Settings before issuing the first invoice, and have an accountant check the template.

To run the public-demo variant, set `DEMO_MODE=1` on an API that points at the seeded demo database: password and provider sign-in are off and a visitor gets one button that signs in as a read-only viewer.

## Testing and quality
`npm test` runs the API suite against a separate `bos_test` database. CI runs it with typecheck on every pull request and builds the image on a release.

## Known limitations
- Lead discovery depends on the free OpenStreetMap servers and can be slow or empty when they are busy.
- The Impressum and Privacy pages are compliance drafts, not reviewed by a lawyer.

## Documentation
| File | Content |
|---|---|
| `documentation/architecture.md` | layers and data flow |
| `documentation/integrations.md` | OpenStreetMap, sign-in providers |
| `documentation/security-and-compliance.md` | sessions, CSRF, GDPR and TKG notes |
| `documentation/roadmap.md` | what is built and what is next |
| `CHANGELOG.md` | what changed per release |

## Security
Sessions are random tokens hashed in the database, every write needs a CSRF header, passwords use scrypt, and issued invoices and the audit log are immutable by database trigger. Details in `documentation/security-and-compliance.md`.

## License
All rights reserved. The source is public to read; it is not licensed for reuse.
