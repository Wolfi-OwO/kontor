# UC-10 Invoice and get paid

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | None |
| Goal | Bill correctly and record the money. |
| Trigger | Work is ready to bill. |

## Preconditions
- Company settings are complete.
- The customer has a street and city.

## Main success scenario
1. The owner creates a draft invoice.
2. The owner issues it; Kontor assigns the next gapless number and freezes parties and totals.
3. The owner downloads the PDF, sends it outside Kontor and marks it sent.
4. The owner records a payment.
5. Kontor sets the invoice to partially paid or paid.
6. The owner issues a receipt for the payment.

## Extensions
- 1a. A draft may be deleted.
- 2a. Settings or customer address incomplete: issuing is refused.
- 2b. Over EUR 10,000 without the customer's UID: refused.
- 4a. The payment exceeds the open amount: refused.

## Postconditions
- Success: The invoice and payment are on record.
- Failure: No number is used up.

## Business rules
- An issued invoice cannot be edited or deleted; the database enforces it.
- One receipt per payment.

## Traceability
- Screens: `/invoices`, `/invoices/:id`, `/payments`
- API: `POST /api/invoices/:id/issue`, `POST /api/invoices/:id/payments`
- Tests: `application/tests/invoices/`
