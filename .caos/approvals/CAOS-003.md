# CAOS-003: demo as a route of the main app, with static data

Status: approved 2026-12-18; built and released as v0.24.0, deployed; old demo host redirected and stack stopped 2026-12-18 (user: "stop it directly")

## Request
"The demo application should also be deployed with the main application, just a route with static data."

## Today
A second stack (`/opt/kontor-demo`: own app container, own Postgres, nightly restart, reseed via `scripts/seed-demo.ts`, `DEMO_MODE=1`) serves demo.kontor.woofi-developments.at. It needs its own compose copy, DEMO_TAG bump and deploy step, and it drifts from production (it was on v0.23.0 while others moved).

## Proposal
Serve the demo from the production image at `/demo`, with no database and no second container.
- The frontend gets a demo mode: an API client that answers from a bundled static fixture (the seed data as JSON, generated at build time from the same seed definitions) instead of calling `/api`. All pages work read-only; writes show the existing "Demo, nothing is saved" toast.
- `/demo` and everything under it is public (no login), `noindex`, and never touches the real session, database or CSRF.
- One deploy ships both. `demo.kontor...` becomes a 301 to `kontor.../demo`; the demo stack is stopped after a week, then removed (approval each).
- The login page's "Open the demo" button links to `/demo`.

## Why this is better
One image, one deploy, no drift, no second Postgres, no nightly reseed; the demo cannot leak or corrupt real data because it has no backend path. Cost: the fixture must be kept in step with the API shapes (a typed fixture plus a test that fails when a route's response type changes).

## Risks
- Pages that use server features (PDF previews, CSV export, assistant) need static stand-ins or a clear "not in the demo" state.
- Router base path `/demo` must not clash with app routes; CSP stays as is (no new origins).

## Steps
1. Typed fixture generator from the seed definitions, tests.
2. API-client switch (demo vs real), read-only guard.
3. `/demo` routing, noindex, login button, e2e suite pointed at `/demo`.
4. Release, then deploy (approval), redirect from the old demo host (Caddy change, approval), retire the demo stack (approval).

## Needs your approval
Start of the work (this document), then the deploy, the Caddy redirect and the removal of the demo stack separately.
