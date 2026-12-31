---
description: Promote approved commits to a release environment (e.g. qa -> main) via a release branch, deploy when required, and open the release PR.
agent: sf-sdlc-orchestrator
---
Promote to environment `${input:stage:Enter the release environment name or branch (e.g. main)}`:
1. Read `environments` from `sdlc.config.json` and confirm the environment uses `promotion.method = "releaseBranch"`.
2. Call `git_preview_release` (optionally with `jiraIds` to filter). Show the proposed release branch name and every candidate commit (SHA, subject).
3. **STOP at Decision Gate (Release commits OK?)**. Wait for the Developer to approve the exact list (they may remove commits).
4. Only after explicit approval, write to the state file (`workflow.stateFilePath`): `release: { stage, approvedCommits: [<full SHAs>] }` and `approvedGates.releaseApproved: true`.
5. Call `git_create_release_branch` with the approved `commits`. If it reports a cherry-pick conflict, STOP and report it; nothing is left half-applied.
6. If the environment has a Salesforce org (`salesforceOrgUrl` or `salesforceOrgAlias`) and `deployBeforePush` is not `false`, run `pwsh -File scripts/Invoke-SFVerify.ps1 -TargetBranch <environment branch> -Deploy`. STOP if it fails. Only the cherry-picked changes are deployed (merged with the environment branch); a `MERGE CONFLICT` or `OVERWRITE BLOCK` must be shown to the developer in full and never worked around.
7. `git_push_branch`, check `git_list_pull_requests`, then `git_create_pull_request` to the environment branch. Title: for example "Release to main: 3 stories (CRM-123, CRM-130, CRM-131)". Description: fill `templates/pull-request.md` with the plain-English part and one plain sentence per included story.
8. Report the PR URL. If the PR was not created (`created: false`), show `openPrUrl` and the full title and description ready to paste. Never merge or enable auto-merge.
