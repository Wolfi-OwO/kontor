# Kontor use cases

Kontor is the workspace of a one-person web business: find leads, offer, deliver, invoice.

## Actors

| Actor | Role |
| --- | --- |
| Owner | Runs the business; the only account that can write in the workspace. |
| Visitor | Tries the read-only demo and can leave feedback. |
| Customer | Reads a shared proposal. |
| External agent | Adds research with a scoped token. |

## Index

| ID | Use case | Primary actor |
| --- | --- | --- |
| [UC-01](UC-01-sign-in.md) | Sign in | Owner |
| [UC-02](UC-02-try-the-demo.md) | Try the demo | Visitor |
| [UC-03](UC-03-find-leads.md) | Find and import leads | Owner |
| [UC-04](UC-04-qualify-a-lead.md) | Qualify a lead | Owner |
| [UC-05](UC-05-send-first-letter.md) | Send a first-touch letter | Owner |
| [UC-06](UC-06-follow-up.md) | Work the follow-ups | Owner |
| [UC-07](UC-07-prepare-a-proposal.md) | Prepare and share a proposal | Owner |
| [UC-08](UC-08-read-a-shared-proposal.md) | Read a shared proposal | Customer |
| [UC-09](UC-09-deliver-a-project.md) | Win a proposal and run the project | Owner |
| [UC-10](UC-10-invoice-and-get-paid.md) | Invoice and get paid | Owner |
| [UC-11](UC-11-cancel-an-invoice.md) | Cancel an invoice with a credit note | Owner |
| [UC-12](UC-12-automate-and-audit.md) | Automate reminders and review the audit log | Owner |
| [UC-13](UC-13-briefings-and-assistant.md) | Read briefings and ask the assistant | Owner |
| [UC-14](UC-14-file-agent-reports.md) | Feed reports and leads through the agent API | External agent |
| [UC-15](UC-15-give-feedback.md) | Give feedback | Visitor |
| [UC-16](UC-16-manage-the-workspace.md) | Manage company settings, sessions and data | Owner |

## Diagram

```mermaid
flowchart LR
  O([Owner])
  V([Visitor])
  C([Customer])
  A([External agent])
  O --> U1["UC-01 Sign in"]
  V --> U2["UC-02 Try the demo"]
  O --> U3["UC-03 Find and import leads"]
  O --> U4["UC-04 Qualify a lead"]
  O --> U5["UC-05 Send a first-touch letter"]
  O --> U6["UC-06 Work the follow-ups"]
  O --> U7["UC-07 Prepare and share a proposal"]
  C --> U8["UC-08 Read a shared proposal"]
  O --> U9["UC-09 Win a proposal and run the project"]
  O --> U10["UC-10 Invoice and get paid"]
  O --> U11["UC-11 Cancel an invoice with a credit note"]
  O --> U12["UC-12 Automate reminders and review the audit log"]
  O --> U13["UC-13 Read briefings and ask the assistant"]
  A --> U14["UC-14 Feed reports and leads through the agent API"]
  V --> U15["UC-15 Give feedback"]
  O --> U16["UC-16 Manage company settings, sessions and data"]
```
