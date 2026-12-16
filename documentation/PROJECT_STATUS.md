# Project status (updated 2026-12-16)

Approval: CAOS-001 approved 2026-12-16 (.caos/approvals/CAOS-001.md).

## Progress
- Done and verified: environment inspection; live services and sitemap read; Search Console baseline from 2026-12-15 (state/digital-presence/report.md).
- Written, not yet reviewed: BUSINESS_PROFILE.md, MASTER_PLAN.md, DECISIONS.md, BLOCKERS.md, NEXT_ACTIONS.md.
- Done and verified locally: three segment landing pages (EN and DE) on portfolio-webpage PR #121: seo-render tests 18 pass, client tests 31 pass, lint and build clean, 390 and 1440 px screenshots without overflow, type hierarchy measured (h1 31/62 px, h2 26 px, body 17 px). Merged by the owner on 2026-12-16 19:31 UTC (#121), released as v7.19.0 at 19:54 UTC (together with #120); NOT deployed, production still answers 404 for /for/*. Go-live viewport matrix still to run before the deploy.
- Done and verified: 12 real leads from Google search results (9 Villach, 3 Klagenfurt) stored in the bos database with source web_search, website findings and scores, through the app's own import and analyser; 87 API tests pass. Two were checked on a 390 px phone: Tom's Moebel and Malerei Lauritsch lay out at 980 and 1013 px with 10 px text (confirmed not mobile-ready); the analyser's no-viewport finding for Grossegger was a false positive (fine at 390 px), so it was not imported. TKG §174 read from RIS (DECISIONS D-009).
- Done: postal addresses for 11 of 12 leads from their own pages or Impressum (Malermeisterin Zebedin still missing); scorer now counts painters and electricians as a fitting industry and Landskron as the target region; first-touch letter template (documentation/sales) and two unsent drafts (private folder, outside git). Four more phone-confirmed sites exist in the list but only 5 of 12 leads are phone-confirmed: Tom's Moebel, Malerei Lauritsch, Tischlerei Perdacher, ET Laure (4) and none else; others carry weaker, homepage-only findings.
- Current task: SEO and Business OS audit work, then the remaining letter set (quotation, follow-up, onboarding).
- Remaining: portfolio conversion work, lead database, sales templates, SEO and local pages, Business OS audit and launch.

## Outstanding approvals
- None for pricing (D-003 closed: keep).
- Anything sent, spent, deployed or published.

## Blockers
See BLOCKERS.md.

## Quality review log
- Lead run (2026-12-16). Complete: partly, 9 of the 30 target. Method notes: Google Maps detail panels stopped rendering after repeated automated use, so the run used Google web search results plus the businesses' own sites; Herold blocks plain requests; Overpass was at capacity all day. Weaknesses: only homepages were analysed (a missing contact link may exist on a subpage); no postal addresses yet; scorer ranks the confirmed phone-broken sites lowest; no leads outside Villach yet.
- Landing pages (2026-12-16). Complete: yes for code, CI on the PR still to be read. Weaknesses found: copy promises a fixed written quote and that code and domain belong to the customer (owner must confirm); no photos or logos, text only; German slugs stay English (/de/for/...); /services itself still has no FAQ and its title is unchanged; no analytics, so conversion cannot be measured yet. Commercial value: gives each segment a page to rank for and to link from outreach.

## Next concrete action
Draft per-segment landing page copy (local business, shop, startup) in German and English, then implement /services changes on a branch of portfolio-webpage.
