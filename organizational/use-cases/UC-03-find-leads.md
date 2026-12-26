# UC-03 Find and import leads

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | OpenStreetMap |
| Goal | Fill the pipeline with businesses worth contacting. |
| Trigger | The owner opens Discover or has a CSV file. |

## Preconditions
- Signed in.

## Main success scenario
1. The owner picks an industry and a place.
2. Kontor searches OpenStreetMap and lists the matches.
3. The owner selects results and imports them.
4. Each import becomes a lead in the stage `discovered` with no outreach basis.

## Extensions
- 1a. CSV import: the file needs a header row with a `name` column and at most 500 rows.
- 1b. The owner enters a single lead by hand.
- 2a. OpenStreetMap is overloaded: Kontor says so and asks to retry.

## Postconditions
- Success: New leads exist and the action is audited.
- Failure: No lead is created.

## Business rules
- A new lead never carries permission to be contacted; the owner decides that.

## Traceability
- Screens: `/discover`
- API: `POST /api/discovery/search`, `POST /api/leads/import`
- Tests: `application/tests/discovery/`, `application/tests/leads/`
