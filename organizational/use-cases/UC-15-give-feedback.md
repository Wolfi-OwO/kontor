# UC-15 Give feedback

| | |
| --- | --- |
| Primary actor | Visitor |
| Supporting actors | Owner reads it |
| Goal | Tell the owner whether they would use the product. |
| Trigger | Someone opens the feedback dialog. |

## Preconditions
- None.

## Main success scenario
1. The person answers yes or no and gives a reason of 5 to 1000 characters.
2. Kontor stores it with the page and whether it came from the demo.
3. The owner reads the list.

## Extensions
- 1a. The reason is too short: rejected.
- 1b. More than 8 submissions in an hour: refused.

## Postconditions
- Success: The feedback is stored.
- Failure: Nothing is stored.

## Business rules
- Only the owner can read feedback.

## Traceability
- Screens: `/feedback`
- API: `POST /api/feedback`
- Tests: `application/tests/feedback/`
