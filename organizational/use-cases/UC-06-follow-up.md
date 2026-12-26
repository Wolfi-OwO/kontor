# UC-06 Work the follow-ups

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | None |
| Goal | Let nothing that needs a nudge go quiet. |
| Trigger | The owner opens Follow-ups. |

## Preconditions
- Signed in.

## Main success scenario
1. Kontor lists what needs attention, each with the measured reason.
2. The owner opens an entry and acts on it.
3. The owner marks a task done.

## Extensions
- 1a. Nothing is due: the list is empty.
- 3a. The owner snoozes a task for 1 to 90 days; it returns at 09:00 on the new date.

## Postconditions
- Success: Handled items leave the list.
- Failure: Items stay listed.

## Business rules
- Listed: overdue invoices; proposals unanswered for more than 5 days; proposals expiring within 7 days; due tasks; leads in contact stages unchanged for 10 days.
- Nothing is sent or changed automatically.

## Traceability
- Screens: `/followups`
- API: `GET /api/followups`, `POST /api/tasks/:id/snooze`
- Tests: `application/tests/followups/`
