# UC-05 Send a first-touch letter

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | Postal service |
| Goal | Make first contact by post. |
| Trigger | The lead has no email basis for outreach. |

## Preconditions
- The lead has a postal address.

## Main success scenario
1. The owner downloads the letter as PDF.
2. The owner prints and posts it outside Kontor.
3. The owner marks it as posted.
4. Kontor moves the lead to `contacted` and creates a follow-up task due in 14 days.

## Extensions
- 1a. No postal address: the letter is refused.

## Postconditions
- Success: The contact is recorded with a follow-up date.
- Failure: The lead is unchanged.

## Business rules
- Kontor sends nothing itself.

## Traceability
- Screens: `/leads/:id`
- API: `GET /api/leads/:id/letter.pdf`, `POST /api/leads/:id/letter-posted`
- Tests: `application/tests/leads/`
