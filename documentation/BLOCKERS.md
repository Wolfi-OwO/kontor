# Blockers and open questions

| Item | Needs | Blocks |
|---|---|---|
| Public business address | decided: none shown | Google Business Profile only as service-area profile if Google allows it; eligibility to be checked |
| Real testimonials or named customers | owner | trust elements; none are invented |
| Tax adviser review of the invoice template | owner | Business OS public deploy |
| Unused tables email_drafts, seo_audits, integrations.config | owner approval to DROP | nothing urgent |
| Owner password from an earlier chat | owner to change it | Business OS deploy |
| Lead discovery run (Villach, first 4 industries) | retry later | All three Overpass servers were at capacity on 2026-12-16 (502 or XML error); no leads fetched yet. Script: scratchpad discover.mts (reuses analyseWebsite). The app's own search already sends a User-Agent and has Nominatim as fallback. |
| Landing-page commitments (fixed written quote; code and domain belong to the customer) | owner to confirm the wording is true for how they work | PR #121 is already merged by the owner; confirm before deploy or edit the lines |
| Deploy of portfolio v7.19.0 | owner approval of the exact command | /for/* pages are 404 in production until then |

## Owner actions that need your own accounts (added 2026-12-18)
1. **Tax regime in Kontor** (decision D-012): sign in, Settings, Tax and terms, choose "Small business exemption", fill legal name, address and IBAN. Until then no invoice can be issued. Confirm D-012 with a Steuerberater or the Finanzamt first if you want certainty.
2. **Real OAuth sign-in test, Google**: on https://kontor.woofi-developments.at press "Google", sign in with the allowed account, expect the dashboard with your avatar in the account menu. Not testable by me: the consent screen needs your password.
3. **Real OAuth sign-in test, Microsoft**: same with the Microsoft button.
4. **Real OAuth sign-in test, GitHub**: same with the GitHub button. In an automated browser the button stayed disabled; use a real pointer.
5. **Rotate the Google client secret** that appeared in a screenshot: Google Cloud console, APIs and Services, Credentials, the Kontor OAuth client, add a new secret, put it in `/opt/business-os/.env` as `GOOGLE_CLIENT_SECRET`, restart the stack, test step 2 again, then delete the old secret.
6. **Delete the extra unused GitHub OAuth client secret** on OAuth app 4121058: GitHub, Settings, Developer settings, OAuth Apps, the app, delete the secret that is not in `.env`.
7. **Remove the old `os.` redirect URIs** in the Google and Microsoft consoles (the host no longer exists).

