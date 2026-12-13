# Changelog

## 0.1.0 - 2026-12-13
First release.
- Sign-in with hashed sessions, CSRF protection, login rate limit, audit log (append-only by database trigger).
- Company settings that block invoicing until the legal fields are complete.
- CRM: companies, contacts, leads, 12-stage pipeline with drag and drop, tasks.
- Lead discovery from OpenStreetMap, import with source and retrieval date.
- Website analyser (SSRF-safe, respects robots.txt) with evidence per finding, and an explained lead score with manual override.
- Invoices with gapless numbers, frozen seller and customer snapshots, Austrian small-business and UID rules, payments, receipts, credit notes. Issued invoices are immutable in the database.
- PDF invoices and receipts in the Woofi type pair.
- Dashboard computed from real rows. Light and dark themes, accent picker.
- Docker image and production compose file.

Not included: proposals, Gmail, projects and time tracking, marketing integrations, automations, AI assistant.
