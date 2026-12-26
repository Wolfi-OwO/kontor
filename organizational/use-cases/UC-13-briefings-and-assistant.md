# UC-13 Read briefings and ask the assistant

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | Optional AI provider |
| Goal | Get an overview and an answer from the workspace's own data. |
| Trigger | The owner opens Briefings or the Assistant. |

## Preconditions
- Signed in.

## Main success scenario
1. The owner reads the latest reports.
2. The owner asks a question.
3. Kontor answers from its records.

## Extensions
- 3a. No model is configured: common questions get fixed, deterministic answers.
- 3b. The provider is unreachable or misconfigured: an error is shown.

## Postconditions
- Success: The owner has an answer.
- Failure: No business record changes.

## Business rules
- The model only sees context built from the database.

## Traceability
- Screens: `/briefings`, `/assistant`
- API: `GET /api/reports`, `POST /api/assistant/ask`
- Tests: `application/tests/assistant/`
