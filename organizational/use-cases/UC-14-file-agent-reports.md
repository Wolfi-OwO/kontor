# UC-14 Feed reports and leads through the agent API

| | |
| --- | --- |
| Primary actor | External agent |
| Supporting actors | None |
| Goal | Let a scheduled agent add research without owner access. |
| Trigger | A scheduled run starts. |

## Preconditions
- The agent holds a service token with the needed scopes.

## Main success scenario
1. The agent reads the workspace state.
2. The agent adds leads and tasks.
3. The agent files a morning, midday, evening or research report.

## Extensions
- 2a. The address objected to being contacted: refused.
- 2b. The nightly lead limit is reached: refused.
- 3a. The token lacks the scope for that report kind: refused.

## Postconditions
- Success: The owner sees the report in Briefings.
- Failure: Nothing is stored.

## Business rules
- The token grants only its scopes; it is not an owner session.

## Traceability
- Screens: `/briefings`
- API: `/api/agent/*`
- Tests: `application/tests/agent/`
