# Kontor design constraints

The rules every screen has to meet. Visual taste lives in the app itself; this file holds what must not drift.

## Direction
A quiet, expensive back office for one owner. Dark by default (`--bg #09090b`, three surface levels), a silver-blue accent for the primary action, amber as the brand colour (logo, favicon, focus ring) and as the single "needs attention" colour. Never grey-on-black: every feature group has its own hue on its icon chip (overview blue, sales amber, projects violet, finance green, communication pink, system teal) and every pipeline stage has its own colour.

## Constraints
- One palette, one theme switch (dark/light). No colour pickers, no per-user schemes.
- Gradients, glows and glass stay out; colour, weight and surface carry the hierarchy.
- Headings a step larger and heavier than their text; like elements the same size; edges aligned (section titles start at the icons' left edge).
- Every interactive element has hover, `:focus-visible`, disabled, loading and error states. Motion uses the shared `--dur` and `--ease` tokens and has a `prefers-reduced-motion` path.
- One tooltip for the whole app (`src/tooltip.ts`); no native `title` look-and-feel.
- The footer is one full-width bar fixed at the bottom on screens of 1024 px and wider.
- No repeated information: a card must not restate its column title (the per-card stage select opens on hover or focus only).
- Verify at 1440x900 and a phone width on the demo data before reporting a UI change; `npm run e2e` must stay green.

## UX laws applied (see `ui-ux-master/references/ux-laws.md`)
- Hick: a page offers the few actions that matter now (Find leads, New invoice), the rest lives in the command palette (Ctrl+K).
- Fitts: primary buttons are large and sit where the pointer already is; touch targets are at least 40 px.
- Miller: group figures (Money, Sales, Delivery), never a flat list of twelve KPIs.
- Jakob: standard CRM and invoice vocabulary and patterns; no clever renaming.
- Tesler: the system does the maths (VAT, due dates, numbering) so the owner does not.
- Postel: accept messy input, normalise it, show what was understood; deletes are confirmed or undoable.
- Peak-end: finishing something (invoice issued, lead won, payment recorded) gets a calm, clear confirmation.

## Dashboards show the next move
From a settle-up UX reel read on 2026-12-17: "Your dashboard shows numbers. It should show the next move."
- A headline figure is followed by the split that says what to do (for example outstanding: 1 overdue, 2 due this week).
- Urgency uses the one warm colour; everything else stays neutral.
- A card ends in a link or action, not only a number.
- Time range and export sit in one quiet toolbar above the cards.
Open work: apply the split-and-act pattern to the Money card.
