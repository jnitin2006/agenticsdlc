<!--
Title: {{JIRA_ID}}: <what changes, in plain words>   e.g. "CRM-123: Show a rating on each account"
Write the "In plain English" part so someone who does not code can understand it. No class names, codes or jargon there.
Release PRs: list every included story in "Stories in this release" and drop the sections that do not apply.
Remove this comment before opening the PR.
-->
## In plain English
- **What changes:** {{one or two simple sentences}}
- **Why:** {{the business need from the Jira story}}
- **Who is affected:** {{users, teams or processes}}
- **How to check it:** {{simple steps to see the change in the sandbox}}
- **Risks or things to know:** {{or "None"}}

## Stories in this release (release PRs only)
- **{{JIRA_ID}}** — {{one plain sentence about what it changes}}

## Technical details
Implements **{{JIRA_ID}}**: {{SUMMARY}}

- **Mode:** {{brownfield | greenfield}}
- **Source Branch:** `{{FEATURE_BRANCH}}`
- **Target Branch:** `{{TARGET_PR_BRANCH}}`

## Standard First, Reuse Before New
- **Standard Salesforce features used:** ...
- **Configured (declarative):** ...
- **Reused:** ...
- **Extended:** ...
- **Created New (justified):** ...

## Changes Overview
| Action | Type | Path / Component | AC |
|--------|------|------------------|----|
| ... | ... | `...` | AC1 |

## Verification Evidence
- Dry-run deploy: `PASS / SKIPPED (reason)`
- Apex tests & coverage: `...`
- LWC Jest tests: `...`
- Static analysis (`sf code-analyzer`): `...`
- Security & access verdict: `PASS / PASS WITH NOTES`

## Security & Access Impact
- Sharing & CRUD/FLS: ...
- Permission Sets / PSGs: ...
- Named Credentials / Secrets check: Clean (no secrets/hardcoded IDs)

## Post-Deploy / Manual Steps
- [ ] Assign Permission Set(s) if applicable
- [ ] Populate CMDT / Named Credential values in target environment if applicable
- [ ] Review rollback notes if brownfield high-risk automation
