---
description: Pull a developer-specified Git branch, report pull status for confirmation, and (once confirmed) create a feature branch from base branch.
agent: sf-sdlc-orchestrator
---
Execute Steps 5–6 of the SDLC flow:
1. Call `git_pull_branch` for branch: `${input:branchName:Enter the branch name to pull}`.
2. Report the exact pull result (commits pulled, HEAD before/after, conflicts, working tree status).
3. Preview the feature branch name with `git_resolve_branch_names`. If the Jira summary is unclear or technical, pass a short plain-English `summary` (3–6 words about what changes), so the name reads like `feature/CRM-123-show-account-rating`.
4. **STOP at Decision Gate (Pull OK?)**, showing the proposed branch name, and wait for my explicit confirmation before creating the feature branch from `branches.createFeatureBranchesFrom` (configured in `sdlc.config.json`).
