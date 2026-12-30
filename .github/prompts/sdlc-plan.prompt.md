---
description: Check standard Salesforce features first, scan org/repo for reusable Salesforce items, and propose a standard-first, reuse-before-new implementation plan.
agent: sf-architect
---
Execute Steps 9–10 of the SDLC flow for JIRA ID `${input:jiraId:Enter JIRA ID}`:
1. Read `sdlc.config.json` (respect `project.mode`: `brownfield` or `greenfield`).
2. Check which standard (out-of-the-box) Salesforce features meet each requirement, then scan the codebase/org for reusable items (`scripts/Scan-SalesforceReuse.ps1` + read-only searches), following `sf-org-reuse-discovery`.
3. Propose the complete implementation plan using `templates/implementation-plan.md`, strictly applying **Standard (OOB) → Configure → Reuse/Extend → New** (constitution principle 2) and documenting security/access impact and test strategy.
4. **STOP at Decision Gate (Plan OK?)** and wait for my approval.
