# CAOS-004: German UI (#60) and proposal share link + PDF polish (#62)
Status: approved 2026-12-18 (both, A then B)

## Inspected
- Frontend: 22 .tsx files, about 1,840 lines, no i18n library; strings are inline English. Austrian number/date formatting already exists (#59).
- Proposals: `GET /proposals/:id/pdf` behind requireAuth; no share token column, no public route.
- Public demo at /demo is a static fixture, so both features must also work there (fixture strings, no API).

## Proposal A: German UI
- Add a tiny typed message catalogue (`i18n/en.ts`, `i18n/de.ts`, `t(key)` hook, no library) and move every UI string into it. Language switch in the account menu and Settings, stored per user (`users.locale`, migration) with browser-language default; `<html lang>` follows it.
- German copy written by me in plain Austrian business German (Angebot, Rechnung, Zahlung, Nachfassen), reviewed against the Impressum wording; invoice and proposal PDFs follow the document's own language setting, not the viewer's.
- Verified by: vitest test that en.ts and de.ts have identical keys, Playwright walk of every route in German at 360 and 1440 (overflow check, long German words), screenshots read with the design skills.
- Ships as v0.25.0. Estimate: 1 session.

## Proposal B: proposal share link and PDF polish
- `proposals.share_token` (random 32 bytes, nullable), owner can create or revoke a link in the proposal screen; public read-only page `/p/:token` and `/p/:token.pdf`, noindex, no auth, rate limited, shows only that proposal (no lead notes, no other data), expires optional.
- PDF polish: header block with business data from Settings, numbered line items, validity date, page breaks, same typography as invoices; checked by rendering and reading the PDF.
- Security: token never logged, constant-time lookup by hash, revoke deletes the hash; tests for revoked/unknown tokens and for leaking no internal fields.
- Ships as v0.26.0. Estimate: 1 session.

## Not included
Customer e-sign/accept buttons, e-mail sending (needs your approval per mail), other languages.

## Risks
German copy is mine, not a translator's: review the Impressum/invoice wording yourself before relying on it. Public route adds attack surface; mitigated as above and covered by a security pass before release.
