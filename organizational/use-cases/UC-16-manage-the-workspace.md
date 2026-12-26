# UC-16 Manage company settings, sessions and data

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | None |
| Goal | Keep the business details, access and data under control. |
| Trigger | The owner opens Settings. |

## Preconditions
- Signed in.

## Main success scenario
1. The owner enters company, tax and bank details.
2. Kontor shows what still blocks invoicing.
3. The owner reviews open sessions.
4. The owner exports leads as CSV or the whole workspace as JSON.

## Extensions
- 1a. A UID in the wrong form is rejected.
- 3a. The owner revokes all other sessions.

## Postconditions
- Success: Settings are saved.
- Failure: Previous settings remain.

## Business rules
- Invoicing needs name, address, IBAN, a VAT regime and a tax number or UID as that regime requires.

## Traceability
- Screens: `/settings`
- API: `PUT /api/settings`, `GET /api/export.json`
- Tests: `application/tests/system/`, `application/tests/auth/`
