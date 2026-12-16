# CAOS-001: Sales and leads first, then Business OS launch and search visibility

Status: APPROVED 2026-12-16 (scope incl. step 8, quality review loop)

## Interview answers
- First priority: sales and leads
- Identity: Woofi Developments, Austria and international (sole proprietor, existing Impressum)
- Customers: local small businesses, shops and e-commerce, startups and SaaS teams
- Spend: free only; anything paid is prepared and waits for approval

## Scope
1. **Positioning and pricing** (documentation/): BUSINESS_PROFILE.md, MARKETING_STRATEGY.md, package and price proposal for three customer segments, DE and EN wording.
2. **Portfolio conversion** (portfolio repo, one PR): rework /services, add per-segment landing pages, clearer contact path, titles under 65 chars, h1 on legal pages. Verified with the viewport matrix and Playwright.
3. **Lead system** (Business OS): lead database with the fields from the master prompt, discovery from OSM with a website analyser (already partly built), follow-up dates. Only publicly available data, no invented contacts.
4. **Sales materials**: proposal, quotation, follow-up and onboarding templates, written in plain professional language. Nothing is sent without explicit approval.
5. **Search visibility**: SEO_STRATEGY.md, local landing pages, re-index requests, Bing Webmaster Tools and Clarity if free. Google Business Profile only after an eligibility check; no invented address.
6. **Business OS launch** (second wave): audit, tenant-isolation tests, then a public deploy after the user approves the exact command.
7. Tracking files: MASTER_PLAN, PROJECT_STATUS, DECISIONS, BLOCKERS, NEXT_ACTIONS, DEPLOYMENT_CHECKLIST in documentation/.

## Out of scope without a further approval
Spending money, paid ads, sending any message, DNS or production changes, DROP of unused tables, legal documents going live, account-recovery changes.

## Open items only the user can answer
- Business email to use everywhere
- Whether a real, publicly shown business address exists (Google Business Profile)
- Real testimonials or customer names allowed in case studies
- Invoice template review by the tax adviser
8. **Quality loop**: after each deliverable a critical self-review (complete, works for real, design quality, UX, weaknesses, commercial value); fix before moving on; evidence in PROJECT_STATUS.md.
