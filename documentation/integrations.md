# Integrations

Every integration has a connection state in `integrations` and degrades to "not connected" without breaking anything else.

| Integration | Purpose | Auth | Cost | Notes |
| --- | --- | --- | --- | --- |
| Google Places API (New) | Lead discovery | API key (server only) | Paid per request after the monthly free credit. Check current pricing before enabling. | No HTML scraping. Places data may only be cached for the periods the terms allow, so the app stores `place_id` and the retrieval date and refreshes instead of keeping a copy forever. |
| OpenStreetMap Overpass | Free discovery alternative | none | Free, rate limited | Used when no Places key is configured. |
| Own website analyser | Lead evidence | none | Free | Fetches one page respecting robots.txt, measures response time, viewport meta, title, meta description, headings, HTTPS, contact links, booking keywords. Optional Lighthouse via PageSpeed Insights API (free key). |
| Gmail API | Drafts, send, inbox match | OAuth 2.0, scopes `gmail.compose`, `gmail.readonly` | Free within quota | Refresh tokens encrypted with AES-256-GCM using `APP_ENCRYPTION_KEY`. Send only from an approved row. |
| Search Console | Queries, clicks | OAuth read-only | Free | Built (Marketing dashboard). |
| GA4 Data API | Traffic, events | OAuth read-only | Free | Built (Marketing dashboard). |
| Google Business Profile | Own listing insights | OAuth | Free | Phase 6, access needs Google approval. |
| Google Ads API | Plan and track | OAuth + developer token | Ad spend costs money | Read and plan only. The app has no code path that creates or enables a campaign. |
| Ollama | Default LLM | local HTTP | Free | Falls back to "AI unavailable" message, never to fake output. |
| Anthropic API | Optional LLM | API key | Per token | Only used when configured and selected in settings. |

Credentials the user must supply are listed in `.env.example`; missing ones disable only their own feature.
