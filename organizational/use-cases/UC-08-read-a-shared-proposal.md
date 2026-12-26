# UC-08 Read a shared proposal

| | |
| --- | --- |
| Primary actor | Customer |
| Supporting actors | None |
| Goal | Read the offer without an account. |
| Trigger | The customer opens the link the owner sent. |

## Preconditions
- The proposal is approved, sent or accepted and the link has not been revoked.

## Main success scenario
1. The customer opens the link.
2. Kontor shows the offer and the seller's details.
3. The customer downloads the PDF.

## Extensions
- 1a. The token is wrong or revoked: a plain "Not found" page.
- 1b. More than 60 requests in a minute: refused.

## Postconditions
- Success: The customer has read the offer.
- Failure: No data is disclosed.

## Business rules
- The page never shows lead records, findings, scores, notes or internal ids.
- The customer cannot accept online.

## Traceability
- Screens: `/p/:token`
- API: `GET /p/:file`
- Tests: `application/tests/proposals/`
