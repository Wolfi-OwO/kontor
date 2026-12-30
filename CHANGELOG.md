# Changelog

## Unreleased

## 0.35.0 - 2026-12-30

- Kontor can be installed as an app; the shell opens offline, says when the server cannot be reached and when a newer version is ready. Signed-in data is never stored.
- A double click no longer creates a record twice, and refused input names the field.
- Keyboard: skip link, focus stays in the list after ticking a briefing, each screen has its own tab title.
- The sign-in page on phones shows the product name; the first load shows a placeholder instead of a black screen.
- The assistant lists only overdue invoices when asked for overdue ones; a too large payment is refused in euros, not cents.
- A NUL byte in input is answered as invalid instead of a server error.
- Website analysis reads pages in linear time and connects only to the address it checked.
- Imported website addresses must be http or https; API answers are not cached and every address has a request ceiling.
- Containers run without capabilities, CI downloads are pinned, and the image moved to Node 24.
- Briefings now opens on an overview of what still needs the owner: mail waiting for an answer, failing workflows, open pull requests and issues, and suggestions. Each row can be opened, ticked off or ignored, and restored again. The list of single runs moved to "Past runs" and no longer shows problem or ignored entries.
- `GITHUB_IGNORED_REPOS` (comma separated names) leaves repositories out of the GitHub lists.

## 0.26.2 - 2026-12-18
- Dashboard: "Needs you today" and the pipeline now sit directly under the revenue tile, so the next move is visible without scrolling (the figure groups follow). Found by comparing against Attio and Pipedrive; the comparison is written up in `documentation/KONTOR_DESIGN_AUDIT.md`.

## 0.26.1 - 2026-12-18
- Design review round with rendered screens (dark and light, 1440 and 390 px). Fixed: the DE/EN switch on the sign-in, legal and demo pages was clipped by the round theme button; the primary action (Add lead, Search, Sign in, New invoice) was a washed-out grey-lavender and is now the brand orange, 5.4:1 against white text in light and well above AA in dark; the revenue tile on the dashboard is a tinted card instead of a solid slab so the orange stays an accent; the sign-in screen's empty left half now shows one worked example (lead, proposal, paid invoice) instead of a blank area.

## 0.26.0 - 2026-12-18
- Proposals can be shared with the customer. On an approved, sent or accepted proposal, "Create customer link" makes a read-only page at `/p/<token>` plus a PDF download at `/p/<token>.pdf`. The page shows only what the customer needs (text, prices, terms, your company line), is never cached or indexed (`noindex`, `no-store`, no referrer), and follows the customer's light or dark setting. The token is 256 random bits, only its SHA-256 is stored, the owner sees the address once when it is made, and "Revoke link" or making a new link ends the old one at once. Anonymous requests are rate limited. Drafts cannot be shared.
- The proposal PDF now carries an ACCEPTED, DECLINED or EXPIRED stamp (ANGENOMMEN, ABGELEHNT, ABGELAUFEN in German) next to the header, like the existing DRAFT one.
- Tests cover: drafts refused, hash-only storage, escaped customer text, no internal fields in the page, 404 for malformed, unknown, revoked and replaced tokens, and the sign-in requirement for creating or revoking.

## 0.25.0 - 2026-12-18
- Kontor now speaks German. A language switch (EN / DE) sits in the account menu and next to the theme button on the sign-in, legal and demo pages; the first visit follows the browser language and the choice is kept per browser. Every screen, toast, dialog, empty state and confirmation is translated into plain Austrian business German (Angebot, Rechnung, Nachfassen), dates and weekdays follow the language, and sentences the server builds (follow-up reasons, website findings, score reasons, automation rules, timeline lines) are translated on display.
- A test fails the build if any text passed to `t()` has no German entry or a German entry changes its `{placeholders}`.
- Not translated yet: the legal pages' body text (left as authored until reviewed), PDFs, and the assistant's answers. The language is stored in the browser, not on the user.

## 0.24.2 - 2026-12-18
- Printing a page (Ctrl+P) used to produce the dark interface with sidebar, footer and buttons. There is now a print stylesheet: black on white, content only, no navigation, notices, buttons or forms, tables and cards kept whole across pages. Checked on an invoice and a proposal.

## 0.24.1 - 2026-12-18
- Light theme: the avatar initials, the trade icons and the three step numbers on Discover sat at 4.49:1 on their own tint, just under AA; they now clear 4.5:1. A measured pass over five screens in both themes finds no other text below AA.

## 0.24.0 - 2026-12-18
- The demo is now a route of the main app: `/demo` runs the whole interface from a bundled snapshot of the seeded demo data, with no backend, session or database behind it. Reading works on every screen, writes say that nothing is saved, downloads and PDFs say they are not part of the static demo, and Discover shows invented example results so its animation still plays.
- The sign-in page links to it ("Open the demo").
- `npm run demo-fixture` (api) regenerates the snapshot from a seeded demo API; a test keeps it free of real business data.

## 0.23.3 - 2026-12-18
- The demo's invoice list no longer shows one customer on every row: the earlier paid invoices belong to different customers and carry due dates in their own month.

## 0.23.2 - 2026-12-18
- Contrast from a measured check of the live demo: the past-month bars in the dashboard revenue chart were 2.3:1 against their card and are now 3.2:1 (dark) and 3.9:1 (light); the orange Sales figures in the light theme were 4.2:1 and are now 5.7:1.
- A test for the profile picture route: 404 until a provider sent one, the stored bytes with `nosniff` and a locked-down CSP, the most recent sign-in wins, no picture without a session.

## 0.23.1 - 2026-12-18
- Settings no longer asks the demo viewer for the owner-only session list (a 403 in the console on every visit).
- The three money tiles on Invoices stack on phones up to 480 px; on a 360 px screen the Overdue tile stuck out 20 px past the edge.
- The sidebar height uses `dvh`, so it no longer slides under the address bar on mobile Safari.

## 0.23.0 - 2026-12-17
- The profile picture from Google, Microsoft or GitHub is saved at sign-in (per provider, in the database, never hot-linked) and shown in the account menu; initials stay as the fallback. Only provider hosts are fetched, images only, 1 MB at most, and a missing picture never blocks the sign-in. Microsoft only hands over a picture when the account has one.
- Google sign-in now also asks for the `profile` scope, which is what carries the picture.
- The demo shows a year of paid invoices, so the dashboard revenue chart has a real shape.
- Dependabot pull requests build on public copies of the official images and no longer need the Azure registry login.

## 0.22.1 - 2026-12-17

- Account menu: the e-mail and the theme button left the bottom of the sidebar. A floating pill top right (initials avatar, name) opens a menu with your e-mail, role, a Light / Dark / Device switch (Device follows the operating system, also when it changes at sunset) and Sign out. On phones the pill sits in the top bar.
- The v0.22.0 release was cut before its pull request merged and contains none of the changes below; this release is the first with them.

- Dashboard: the numbers in the Money, Sales and Delivery cards take their group colour; the overdue count stays red. The hero chart's current-month bar has rounded tops and a softer fill instead of a solid slab.
- Pipeline: each card carries its stage colour on the left edge.
- The address `os.woofi-developments.at` is gone everywhere; Kontor lives at `kontor.woofi-developments.at` and sign-in callbacks use it.
- Dependabot runs monthly. Image: npm and the test tooling are removed from the runtime image.
- Added `documentation/KONTOR_DESIGN_AUDIT.md`.

## 0.21.4 - 2026-12-17
- Pipeline cards no longer repeat their column name in a stage dropdown: it opens on hover or keyboard focus, stays visible on touch screens, and the cards are about a quarter shorter at rest.

## 0.21.3 - 2026-12-17
- The dashboard revenue figure counts up once and the monthly bars grow from the baseline; both stay still when the system asks for reduced motion.

## 0.21.2 - 2026-12-17
- An end-to-end suite (`npm run e2e` in `application/`) signs into a demo instance, opens every page and a lead, checks that writes and export are refused for the viewer, and checks the tooltip and command palette. It runs against the public demo by default.

## 0.21.1 - 2026-12-17
- The frontend has component tests (Empty, Skeleton, Steps, Chips, the delete confirmation dialog and the tooltip) that run in CI with the rest.

## 0.21.0 - 2026-12-17
- The footer is one bar across the full width, fixed to the bottom of the window on desktop; the sidebar ends above it.
- Assistant page redesigned: a centred conversation with four coloured question cards, message bubbles with an avatar and a docked pill-shaped composer.
- Discover leads fills the page before the first search with one tile per trade that starts the search in one click.
- Collapsed pipeline columns keep a real gap between the stage dot and the vertical text, and Negotiation has its own colour.

## 0.20.3 - 2026-12-17
- Discover leads explains itself before the first search with three short steps, and its form controls share one height and baseline.
- Automation switches are visible when off and green when on. Assistant starter chips are readable. Projects in progress get a coloured tag.

## 0.20.2 - 2026-12-17
- Colour on the silver and black: the logo and favicon are amber, every navigation group has its own icon colour, and the dashboard groups carry matching markers. Focus rings use the amber too. Navigation icons sit in tinted chips, each pipeline stage has its own hue on the board and the dashboard funnel, and the revenue bars are green.

## 0.20.1 - 2026-12-17
- The theme control on the sign-in and legal pages is a full circle with the icon filling it.
- One tooltip style everywhere: the browser's native title tooltips are replaced by a single styled tooltip that also shows on keyboard focus.
- README header rebuilt in the NetViz layout; badges that cannot work on a private repository (live release, visitors) are replaced by static ones.

## 0.20.0 - 2026-12-17
- One palette instead of six: near-black surfaces with a silver-blue accent, dark by default, with a light mirror. The colour swatches and the colour-scheme commands are gone; only the light/dark switch remains.
- New logo: a K made of one stem and one folded stroke. Favicon updated to match.
- Sign-in page: the pitch side now uses the dark surface instead of a full silver slab. Fixed a white revenue bar on the dashboard card.

## 0.19.0 - 2026-12-17
- Settings shows the document numbers: last issued and next number for invoices, credit notes and receipts. Prefixes stay fixed because Austrian numbers must be gapless.
- New "Download all data" in Settings: one JSON file with leads, projects, invoices, payments and company settings, without sign-in data or keys. Owner only; the demo explains why it has nothing to download.

## 0.18.0 - 2026-12-17
- New /demo address: on a demo instance it opens the demo workspace directly; on the real instance it forwards to DEMO_URL when one is configured and otherwise says the demo is not available yet.
- The colour scheme and light/dark control now also appears on the sign-in page, the legal pages and the demo entry, so one choice applies across the whole application.

## 0.17.1 - 2026-12-17
- Renamed the repository to Kontor (github.com/Wolfi-OwO/kontor), the npm workspace scope to @kontor and the container image to ghcr.io/wolfi-owo/kontor. Releases publish the image under the old name as well until the server's compose file is switched over.

## 0.17.0 - 2026-12-17
- Delete for tasks (lead page), time entries (project page) and draft invoices. Drafts have no number yet, so deleting one leaves no gap; issued invoices still refuse deletion and are cancelled with a credit note. Time entry and draft deletions are audit-logged.
- The credit-note button uses the styled confirmation dialog instead of the browser's own.

## 0.16.0 - 2026-12-17
- Pipeline: a Select mode picks several leads at once, then moves them to a stage or deletes them. A lead that cannot be deleted (it has invoices or projects) fails alone and the rest still go through, with one summary message.

## 0.15.0 - 2026-12-17
- Pipeline: Export CSV and Import CSV. Import accepts comma or semicolon files (Excel in Austria), skips leads whose name and city already exist instead of overwriting them, reports invalid rows, and takes at most 500 per file. Export prefixes cells that start with = + - or @ so a spreadsheet cannot run them as formulas.

## 0.14.0 - 2026-12-17
- Follow-ups: task reminders have Done and Snooze 1 week buttons. Snoozing moves the due date a week ahead and the reminder returns then.

## 0.13.0 - 2026-12-17
- Each lead has an activity list: creation, stage moves, website analyses, tasks added and done, proposals and the posted letter, newest first. Built from records that already exist, so nothing is stored twice.

## 0.12.1 - 2026-12-17
- The lead page shows the postal address and has an inline editor for street, postcode and city, so leads found without an address can get a letter.

## 0.12.0 - 2026-12-17
- Letter workflow: a lead page can produce a first-touch letter as PDF (sender block, recipient address, data source and objection note) and mark it as posted, which moves the lead to Contacted and plans a follow-up two weeks later. Leads without a postal address are refused with a clear message. The confirm dialog no longer shows neutral actions in red.

## 0.11.0 - 2026-12-17
- Settings lists where the account is signed in and can sign out every other session, for example after losing a laptop. Owner only, written to the audit log.

## 0.10.1 - 2026-12-17
- Each screen and the legal pages load as their own file on first visit; the main bundle went from 455 kB to 392 kB (127 kB gzipped).
- The Feedback page tells a read-only viewer it is owner only, instead of claiming there is no feedback.

## 0.10.0 - 2026-12-17
- Keyboard shortcuts: `?` lists them, `g` then `d`, `l`, `p`, `o`, `j`, `i`, `f` or `s` jumps to a page. Ignored while typing in a field. Also reachable from the command palette.

## 0.9.2 - 2026-12-17
- Accessibility: an automated axe scan of the sign-in page and four app pages across all twelve scheme and theme combinations now finds no violations. Fixed table header, status tag, chart label and sign-in text contrast, added a main landmark to the sign-in page and a label for the empty audit-log column.

## 0.9.1 - 2026-12-17
- A page that crashes while drawing now shows a message inside the layout instead of blanking the whole app; leaving the page resets it.

## 0.9.0 - 2026-12-17
- Toasts confirm deletes and stage moves, and show errors. A failed drag in the pipeline used to fail silently.

## 0.8.0 - 2026-12-17
- Command palette (Ctrl+K) can now do things, not only go places: switch colour scheme, toggle light or dark, send feedback. Search matches words in any order.

## 0.7.3 - 2026-12-17
- Fixed: the script that applies the saved theme before first paint was inline and blocked by the Content-Security-Policy, so themes flashed the defaults on the live site. It is now a file served from the same origin.
- Sign-in inputs are 44 px tall for touch.

## 0.7.2 - 2026-12-17
- Sign-in: removed a duplicate divider above the provider buttons.
- Demo seed has 12 fictional leads across every stage.

## 0.7.1 - 2026-12-17
- Fixed: on phones (up to 900 px) the footer covered the whole page, so every screen showed only the footer. Present since 0.5.0.
- The Feedback entry is hidden from the read-only demo viewer, and the audit log no longer logs a React key warning.

## 0.7.0 - 2026-12-17
- Anonymous feedback: a Feedback link in every footer asks yes or no plus why. Stores no e-mail, IP or user id; 8 answers per hour per sender. The owner reads them under System, Feedback.
- Privacy page describes it. The demo seed can now be run repeatedly without doubling rows.

## 0.6.0 - 2026-12-16
- New sign-in page: pitch panel beside the form, provider buttons with their marks.
- Demo mode (`DEMO_MODE=1`, own database): one-click read-only sign-in as a fictional viewer, password and provider sign-in off, a note on every page. Off by default.

## 0.5.1 - 2026-12-16
- Impressum: removed two lines that could not be verified (named trade authority, membership placeholder).
- Lead discovery gives the map servers one shared 45 second budget, so the Nominatim fallback can still answer before the page gives up.

## 0.5.0 - 2026-12-16
- The app is now called Kontor.
- Footer like the other apps (copyright, build chip, Status, Impressum, Privacy Policy, Contact) on every screen, including sign-in; public /impressum and /privacy pages; `GET /api/version`.
- Six curated colour schemes (Pine, Ink, Claret, Bronze, Graphite, Aubergine) in light and dark replace the hue slider; the saved choice is applied before first paint.
- Select menus use Radix; brand icons on the sign-in buttons; isometric empty states; staggered page entrance and calmer hover effects.
- Lead discovery shows a searching state, a patience note after 10 seconds, a time-out message and an outcome summary.
- Leads and proposals can be deleted from their pages behind a confirm dialog. Leads with invoices or projects, and accepted proposals, are kept for the books.

## 0.4.0 - 2026-12-16
- Sign in with Google, Microsoft or GitHub next to the password. A provider account signs in only after it was bound to the owner: first sign-in needs a verified e-mail from `OAUTH_ALLOWED_EMAILS`, after that the provider's stable id is what counts, so a changed address cannot take the account over. Only personal Microsoft accounts are accepted. PKCE and a checked state value on every flow; the buttons appear only for providers that have credentials.
- Release workflow: a published release tests, builds the image, pushes it to GHCR and deploys over the forced-command key after the owner approves `production`; rolling back means running it again from an older release.
- Sales documents: the e-mail drafts are gone, the first touch stays a postal letter.
- Behind the production proxy the login rate limit now counts the real client address (`trust proxy`).

## 0.3.1 - 2026-12-16
- New palette: warm paper grounds with a pine accent, one solid accent card for the key number; invoice and receipt PDFs share it, with a coloured header band, a payment card and a scannable "Zahlen mit Code" QR.
- Audit log (filter, search, paging, detail) and Activity feed read from the append-only audit table.
- Automations: four rules that only create internal tasks, all off by default, idempotent, run hourly or on demand.
- AI assistant answers from your records only; a local or hosted model can be connected, a failure is an error and never invented text.
- SEO assistant: fifteen measurable checks on any public page with evidence, a fix per failure, score history.
- Lead discovery no longer fails when the public Overpass server is busy: it tries the mirrors, ignores an XML error page sent with HTTP 200, and falls back to Nominatim.
- Marketing dashboard, SEO assistant, Google Ads, Inbox and the Google connection were built and then removed again at the owner's request. Their two empty tables (`email_drafts`, `seo_audits`) and the `integrations.config` column from migrations 002 and 003 are left in place and unused.
- UI overhaul: app shell with a phone drawer and top bar, command palette (Ctrl/Cmd-K), outline icons, picker moved into the sidebar footer.
- Dashboard: one revenue figure with a six-month chart, figures grouped as ledger rows with dotted leaders, a "needs you today" list from follow-ups.
- Pipeline: empty stages collapse to rails and open while dragging, cards show score band and age, touch devices get a move-to select on every card.
- Loading skeletons, wrapped evidence text, per-theme scrollbars.
- Invoices, proposals and projects: summary strip, filter chips, status steps, a rail for payments and dates; tables become cards on phones.
- Settings in sections, honest placeholders that say what a page will do, new sign-in card.
- Scales from 360 px phones to 4K TVs: checked at 360, 390, 768, 1024, 1440, 1920, 2560, 3440 and 3840 px for overflow, 12 px text floor and a visible sidebar footer.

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
