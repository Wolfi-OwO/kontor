# Changelog

## Unreleased
- UI overhaul: app shell with a phone drawer and top bar, command palette (Ctrl/Cmd-K), outline icons, picker moved into the sidebar footer.
- Dashboard: one revenue figure with a six-month chart, figures grouped as ledger rows with dotted leaders, a "needs you today" list from follow-ups.
- Pipeline: empty stages collapse to rails and open while dragging, cards show score band and age.
- Loading skeletons, wrapped evidence text, per-theme scrollbars.

## 0.2.0 - 2026-12-13
- Proposals: written from the lead's measured findings, editable, prices only from me, approve to freeze, PDF. A model failure is shown as an error and never replaced by invented text.
- Accepting a proposal creates a project with starter tasks and marks the lead won.
- Projects and time tracking: hours, effective hourly rate, invoiced and paid net, draft invoice from hours.
- Follow-ups: overdue invoices, quiet proposals, expiring offers, due tasks and idle leads, each with its measured reason.
- Phone layout fixes (tables, grid), Menu button hidden on desktop, favicon.
- Gmail is not in this release.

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
