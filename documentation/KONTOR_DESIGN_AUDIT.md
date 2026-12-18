# Kontor design audit, 2026-12-17

Evidence: Playwright screenshots of the public demo (https://kontor.woofi-developments.at/demo), dark and light at 1440x900 and dark at 390x844, routes Dashboard, Pipeline, Discover, Invoices, Settings. Viewed this session: dark dashboard, dark pipeline, dark discover, light dashboard, light invoices, dark phone dashboard. Settings and the other phone routes were captured but not reviewed; Proposals, Projects, Follow-ups, Assistant, Activity and Automations were not captured at all. This audit makes no claim about those.

## Product
A private sales and billing tool for a one-person web business in Austria: find local businesses without a website, move them through a pipeline, send a first letter, write a proposal, invoice. One owner, used daily, German-speaking, no team features.

## What works
- The sidebar groups by job (Sales, Projects, Finance, Communication, System) and every group has its own icon hue in a tinted container. This is the colour rule applied correctly.
- Discover: the trade cards have a coloured initial each and three numbered steps; the empty state teaches the flow.
- Dashboard "Needs you today" shows the next move (overdue invoice first), not only totals.
- Invoices: money in a mono face, overdue in red, status pills, tab counts. It reads like a finance tool.
- Six palettes, light and dark, contrast audited in tests.

## Weaknesses (concrete)
1. **Hero chart (fixed in this branch).** One month of data: a solid black (dark theme) or white (light theme) bar among flat stubs read as a hole. Rounded tops and a softer fill added. A real fix is more history; the demo seeds only December.
2. **Dashboard numbers are all one colour.** Money, Sales and Delivery cards have a coloured dot and white values. Outstanding amount, qualified leads and active projects could carry their group hue. Weak colour hierarchy inside the cards.
3. **Pipeline fills 55 percent of the screen.** The board ends at about y=635 of 900; the rest is black. Cards are identical rectangles; the score is a 6 px dot. A score bar or a coloured left edge by stage would add information.
4. **Every card repeats a stage select on touch and in headless**, which is the same control eleven times in a column. It hides on hover-capable devices only; on a laptop with a touchscreen it stays. Consider a drag handle plus the menu on long press.
5. **Invoices page is mostly empty** with three rows: no summary of what to do next beyond the Overdue tile. A "send reminder" action on the overdue row would use the space.
6. **Primary button colour differs per scheme and in dark mode is pale periwinkle**, which is correct for contrast but reads as disabled next to the grey secondary button. Check that `New invoice` and `Add lead` read as the main action in all six schemes.
7. **Layout sameness.** Dashboard, Invoices and Settings share one skeleton (title, subtitle, action buttons right, cards). Only Pipeline and Discover have their own composition. The design constitution asks for unique pages.
8. **Typography.** Schibsted Grotesk body with JetBrains Mono for numbers is a deliberate pairing and works; headings are only slightly larger than body in the cards (16 vs 14), measured earlier, within the rule but flat.

## Recommendations
- Colour the numbers by group (green money, amber sales, violet delivery), keep the labels neutral.
- Pipeline: left edge of each card in the stage colour, score as a small bar, board height to content with a quiet "drop here" footer instead of empty black.
- Invoices: inline "remind" on overdue rows; empty tail replaced by an aging summary (0-7, 8-30, 30+ days).
- Seed twelve months of demo revenue so the hero chart shows a trend.
- Give Settings a different composition (two columns, sticky section index) so it stops sharing the dashboard skeleton.

## Palette and type (existing, kept)
Brand orange for the logo (`#f08a24` family); per-group hues: money green, sales amber, delivery violet, communication rose, system teal. Fonts: Schibsted Grotesk, JetBrains Mono. No change proposed; changing the identity is not justified by what the screenshots show.

## Reference comparison
Not done. A side-by-side render against Linear, Attio and Stripe is still open (task #36); until then no claim is made about parity.

## Score (from the screenshots reviewed, not the whole app)
| Category | Score | Biggest weakness |
|---|---|---|
| Originality | 7 | dashboard and invoices share a skeleton |
| Colour | 7 | numbers monochrome, primary button pale in dark |
| Typography | 8 | card headings only one step up |
| Iconography | 8 | consistent; group hues good |
| Layout | 7 | pipeline leaves half the screen empty |
| Hierarchy | 7 | hero chart weak with little data |
| Interaction | 8 | hover-only stage select |
| Product identity | 8 | clear tool for one job |
| Responsive | 7 | only the phone dashboard was reviewed |
| Polish | 7 | empty tails on Invoices and Pipeline |
Average 7.4: below the 8 target. Not at the gate yet.

## Reference comparison, 2026-12-18
Captured at 1440x900 from the public marketing pages of Linear, Attio, Pipedrive and Stripe Invoicing (their apps are behind sign-in, so only the product shots on those pages were comparable; Notion Calendar was not captured). Claims about their apps rest on those shots only.
- **Primary action:** Pipedrive (violet button on a green hero), Attio (near-black solid) and Linear (white pill on black) all have exactly one dominant action colour. Kontor's was a pale grey-lavender; now brand orange (v0.26.1).
- **Chrome:** Linear and Attio keep the sidebar to one quiet hue with a single selected row. Kontor tints icons per feature group on purpose (house colour rule); keep, but the active row must stay the only filled row. It is.
- **Next move:** Attio's home opens with a prompt ("How do I win my deal...") and Pipedrive's board shows urgency as a tinted card (red = overdue). Kontor's "Needs you today" sat below the fold on a 900 px screen; moved directly under the revenue tile (v0.26.2).
- **Not copied:** Linear's gradient hero and Attio's soft background glow, both listed AI-look tells in this project's rules.
- **Still open:** urgency is only a dot colour in Kontor's Needs-you list; Pipedrive-style tinted cards for overdue items would read faster. Candidate for the next round.
