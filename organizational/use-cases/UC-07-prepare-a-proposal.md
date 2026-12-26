# UC-07 Prepare and share a proposal

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | Optional AI provider |
| Goal | Put a priced offer in front of a customer. |
| Trigger | The owner creates a proposal from a lead. |

## Preconditions
- If the lead has a website, it has been analysed.

## Main success scenario
1. Kontor creates a draft with the owner's standing conditions and no prices.
2. The owner edits the text and adds price lines.
3. The owner approves the draft, which freezes text and prices.
4. The owner creates a share link or downloads the PDF.
5. The owner sends it outside Kontor.

## Extensions
- 1a. The website has not been analysed: refused.
- 1b. A language other than German or English needs a configured AI provider.
- 3a. No price line or no text: approval is refused.
- 4a. A draft cannot be shared.
- 4b. A new link replaces the old one; the owner can revoke it.

## Postconditions
- Success: An approved proposal exists that the customer can read.
- Failure: The draft is unchanged.

## Business rules
- Only drafts can be edited or approved.
- The share token is shown once and only its hash is stored.

## Traceability
- Screens: `/proposals`, `/proposals/:id`
- API: `POST /api/leads/:id/proposals`, `POST /api/proposals/:id/approve`, `POST /api/proposals/:id/share`
- Tests: `application/tests/proposals/`
