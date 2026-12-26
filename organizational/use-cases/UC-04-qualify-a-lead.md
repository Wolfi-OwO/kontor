# UC-04 Qualify a lead

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | The lead's website |
| Goal | Decide, from measured facts, whether and how to pursue a lead. |
| Trigger | The owner opens a lead. |

## Preconditions
- The lead exists.

## Main success scenario
1. The owner starts the website analysis.
2. Kontor stores findings with evidence and a score with reasons.
3. The owner adds contacts, notes and tasks.
4. The owner moves the lead along the pipeline; the move is audited.

## Extensions
- 1a. The website address is private: the analysis is refused. If it cannot be reached, the error is shown.
- 1b. A later run replaces the earlier findings instead of adding to them.
- 4a. The owner deletes the lead. If it has invoices or projects, deletion is refused and the lead should be marked `lost`.

## Postconditions
- Success: The lead's stage and findings reflect what is known.
- Failure: The lead is unchanged.

## Business rules
- Stages: discovered, analyzed, qualified, contact_research, ready_for_outreach, contacted, response_received, meeting_scheduled, proposal_sent, negotiation, won, lost.

## Traceability
- Screens: `/pipeline`, `/leads/:id`
- API: `POST /api/leads/:id/analyse`, `POST /api/leads/:id/move`
- Tests: `application/tests/leads/`, `application/tests/discovery/`
