# CAOS-002: all apps on one standard (legal data, README, badges, screenshots)

Status: approved 2026-12-18 (user selected "Start README/badges/screenshots for all apps")

## Scope
Burrow, NetViz (network-visualizer), Nutrilens, Metrion, portfolio-webpage and Kontor. Not the small tools (weather-cli, lattice, ml-visualizer, dev-utilities, pandoc-*, hypr-desktop, learnsphere, alpinfex, cli-image-upscaler): they get a README check only if you want it.

## What changes per app
1. **README to the NetViz standard** (`readme-standard` skill): header and hero screenshot, the same badge groups (CI, lint, container scan, release, license, coverage where it exists, visitors, community, tech stack), per-page screenshots under `docs/screenshots/`, "Why it is built this way", stack, getting started, project structure.
2. **Screenshots retaken** from the live app or demo at 1440x900, dsf 2, current build; old ones replaced.
3. **Legal pages and invoices carry the same business data** (name, address, Steuernummer, contact) as the Impressum on the portfolio site; Kontor's Impressum stays the reference. No UID is invented: it stays out until the VAT decision is made (task #80).
4. **GitHub repo description and topics** checked (all six have descriptions already).

## Current gaps (measured 2026-12-18)
| App | README lines | badge lines | screenshot files |
|---|---|---|---|
| NetViz (reference) | 291 | 21 | 2 dirs |
| Burrow | 221 | 21 | 12 |
| Nutrilens | 156 | 17 | 4 |
| Metrion | 188 | 4 | 2 |
| Portfolio | 227 | 15 | 0 |
| Kontor | ~120 | fewer groups | 8 |

## Order and gates
Per app: branch, README + screenshots, gitleaks `--no-git` scan and hand sweep (addresses, coordinates, place names, real customer names), PR, wait for checks, squash-merge. README and screenshots only: no version bump, no deploy, no production change. Any app code change found on the way (bugs) is fixed in a separate PR and, if it needs a release, asked for separately.

## Needs your approval
Pushing to the five other public repos (each push after a scan). No spending, no deploys, no DNS.

## Not included
Rewriting history in other repos, new CI workflows, new badges that need an external service account (codecov tokens): listed as follow-ups if missing.
