# Roadmap

Order is by money: the first usable loop is discover → analyse → proposal → Gmail draft → CRM, then finance.

| Phase | Content | Stage |
| --- | --- | --- |
| 1 Foundation | Repo, Postgres, migrations, auth, settings (company data), audit log, money library, dashboard from real rows | API in progress |
| 2 CRM | Leads, customers, pipeline (12 stages), tasks, notes, tags | |
| 3 Lead intelligence | Discovery (Places / OSM), website analyser with evidence, scoring with explanation and override | |
| 4 Sales | Proposal builder, PDF, Gmail OAuth, drafts, approve + send, outreach-basis gate, suppression list | |
| 5 Finance | Invoices (immutable once issued), credit notes, receipts, payments, PDF, Austrian VAT config | |
| 6 Marketing | Search Console, GA4, SEO assistant, Ads planning (read only) | |
| 7 Automation | pg-boss jobs, follow-up rules, notifications, AI assistant with read tools. Nurturing sequences are drafts only and gated by the lead's outreach basis. Priority flag = engagement signals (replies, opens only where legally tracked, proposal views, task age) plus an explained prediction, same rule as scoring: every point has a reason, owner can override. | |
| 8 Production | Security and GDPR review, e2e tests, backups, deploy docs | |

Frontend follows the four stages: `wireframes/` → `mockups/` → `prototypes/` → `application/`, each reviewed before the next.
