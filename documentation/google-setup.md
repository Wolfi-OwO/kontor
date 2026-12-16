# Connecting Google

Marketing dashboard, Google Ads and the Inbox read from Google. Until you connect, those pages say "not connected" and show only what your own records can show. Nothing here is estimated.

## What only you can do

I cannot create the account for you: Google asks for a password, an SMS code and a captcha, and those must come from you.

1. **Account.** Two ways, both fine for this app:
   - Free: a normal Google account (a Gmail address), e.g. `woofi.developments@gmail.com`. Costs nothing.
   - Google Workspace on your own domain (`office@woofi-developments.at`). This is a paid plan per user and needs the domain verified with a DNS record. Worth it once you want a business address on your own domain.
   The app does not care which one: only the credentials change.
2. **Cloud project** at console.cloud.google.com (free). Enable these APIs: Gmail API, Google Search Console API, Google Analytics Data API, and Google Ads API if you run ads.
3. **OAuth consent screen**: user type External, app name "Woofi Business OS", add your own address as a test user. While the app stays in "Testing", only test users can sign in, which is exactly right for a private tool. Gmail scopes are "restricted"; you do not need Google's verification as long as only you use it, but the refresh token of a testing app expires after 7 days, so publish it to "In production" for yourself once, or reconnect weekly.
4. **Credentials**: create an OAuth client of type "Web application". Authorised redirect URI, exactly:
   - local: `http://localhost:5180/api/google/callback`
   - live: `https://<your-domain>/api/google/callback`
5. Put the values in the API environment (see `.env.example`) and restart the API:
   ```
   GOOGLE_OAUTH_CLIENT_ID=...
   GOOGLE_OAUTH_CLIENT_SECRET=...
   APP_ENCRYPTION_KEY=<openssl rand -hex 32>
   PUBLIC_URL=http://localhost:5180
   ```
6. Open Marketing dashboard, press "Connect Google account", approve the permissions on Google's page.
7. Enter the GA4 property id (Analytics, Admin, Property settings) and the Search Console property (`sc-domain:woofi-developments.at` for a domain property).

## Google Ads (optional, read-only)

The Ads API needs a developer token from a Google Ads manager account (API Center). Google reviews the application; basic access is enough for reading your own account. Then set `GOOGLE_ADS_DEVELOPER_TOKEN` and enter the customer id on the Google Ads page. `GOOGLE_ADS_API_VERSION` defaults to `v21`; if Google retires that version, set the current one. The app has no code that creates, edits or pauses a campaign.

## Sending mail: the rules built in

A message leaves only after all of this, in order:

1. You wrote or approved a draft in the Inbox ("Approve").
2. You pressed "Send…" and then confirmed with the recipient's address named on the button.
3. The outreach check passes: the draft is linked to a lead whose recorded lawful basis is consent, existing customer or reply to an inbound request; the address is not on the do-not-contact list; the message contains an opt-out line (added automatically); your company name, address and email are filled in Settings.

A failing check marks the draft "blocked" with every reason and writes an audit entry. Austrian TKG 2021 treats unsolicited electronic mail as allowed only with prior consent, so a cold lead without consent is blocked by design. This is a technical safeguard, not legal advice; have a lawyer check the outreach rules before the first real campaign.

## What is verified

The token storage, the auth URL, the Gmail send path, the outreach gate, and the GA4, Search Console and Ads response mapping are covered by automated tests against a fake Google. They have not been run against the real Google APIs, because that needs your credentials. The first live connection is the real test; if Google answers with an error, the page shows Google's own message.
