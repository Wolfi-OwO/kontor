# UC-12 Automate reminders and review the audit log

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | None |
| Goal | Have routine tasks created and see who did what. |
| Trigger | The owner opens Automations or Audit log. |

## Preconditions
- Signed in.

## Main success scenario
1. The owner switches a rule on.
2. A run creates tasks for the cases the rule matches.
3. The owner reviews the audit log, filtered by record or text.

## Extensions
- 1a. All rules start switched off; a run then does nothing.
- 1b. An unknown rule is rejected.

## Postconditions
- Success: Tasks exist and every action is traceable.
- Failure: No task is created.

## Business rules
- The audit log cannot be edited or deleted; the database refuses.

## Traceability
- Screens: `/automations`, `/audit`
- API: `POST /api/automations/run`, `GET /api/audit`
- Tests: `application/tests/system/`
