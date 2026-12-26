# UC-09 Win a proposal and run the project

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | None |
| Goal | Turn an accepted offer into tracked work. |
| Trigger | The customer says yes. |

## Preconditions
- The proposal is approved or sent.

## Main success scenario
1. The owner marks the proposal accepted.
2. Kontor marks the lead `won` and creates a project with the agreed price and five starter tasks.
3. The owner records time and completes tasks.
4. The owner sets the project status.

## Extensions
- 1a. The customer says no: the owner marks it declined.
- 3a. A wrong time entry is removed; no invoice changes.
- 4a. The owner creates a draft invoice from the tracked hours at a rate they enter. With no hours it is refused.

## Postconditions
- Success: A project records the agreed work.
- Failure: The proposal keeps its state.

## Business rules
- Only approved or sent proposals can be accepted or declined.

## Traceability
- Screens: `/proposals/:id`, `/projects`, `/projects/:id`
- API: `POST /api/proposals/:id/accept`, `POST /api/projects/:id/time`
- Tests: `application/tests/projects/`, `application/tests/proposals/`
