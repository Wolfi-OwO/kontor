# UC-11 Cancel an invoice with a credit note

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | None |
| Goal | Correct a wrong invoice without altering the books. |
| Trigger | An issued invoice is wrong. |

## Preconditions
- The invoice is issued and has no payments.

## Main success scenario
1. The owner requests a credit note.
2. Kontor issues it with its own number and negated lines.
3. Kontor marks the original cancelled.

## Extensions
- 1a. The document is a draft, already cancelled or not an invoice: refused.
- 1b. Payments exist: refused, to be refunded and reviewed by hand.

## Postconditions
- Success: Both documents are on record.
- Failure: The invoice is unchanged.

## Business rules
- Numbers are never reused.

## Traceability
- Screens: `/invoices/:id`
- API: `POST /api/invoices/:id/credit-note`
- Tests: `application/tests/invoices/`
