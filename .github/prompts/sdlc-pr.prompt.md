---
description: Deploy if required, stage approved files, commit (after developer confirmation), push feature branch, create PR to the featurePullRequestTarget environment, and post PR link to JIRA.
agent: sf-sdlc-orchestrator
---
Execute Step 17 of the SDLC flow for JIRA ID `${input:jiraId:Enter JIRA ID}`:
1. Confirm Developer approved **Changes OK?**.
2. Read `branches` and `environments` from `sdlc.config.json`. If the `featurePullRequestTarget` environment has a Salesforce org (`salesforceOrgUrl` or `salesforceOrgAlias`) and `deployBeforePush` is not `false`, deploy first with `pwsh -File scripts/Invoke-SFVerify.ps1 -Deploy -TestClasses "<the story's test classes>"` and STOP if it fails. Commit and push are refused until a successful deploy of the current source is recorded. If the deploy, push or PR stops with `MERGE CONFLICT`, `OVERWRITE BLOCK` or `DELETE BLOCK`, show the developer the full message (files, or who/when/what) and point them to `docs/SETUP-GUIDE.md` section F4. Do not merge, commit or retry another way; wait for the developer.
3. Inspect `git_status`, show the explicit files to stage (never `.env` or secret files), and **ask the Developer to confirm the commit** unless they already confirmed these exact files at the Changes OK gate. If the file list changed since then, ask again.
4. After confirmation, commit using `git.commitMessageTemplate`, with the summary in plain words (for example "CRM-123: Show a rating on each account").
5. Push the feature branch via `git_push_branch`.
6. Check for existing PRs (`git_list_pull_requests`), then open the PR to `branches.featurePullRequestTarget` via `git_create_pull_request`. Title: `<Jira ID>: <what changes, in plain words>`. Description: fill `templates/pull-request.md`, starting with the plain-English part (what changes, why, who is affected, how to check it, risks) and removing the guidance comment and the release-only section. Never merge.
7. If `git_create_pull_request` returns `created: false` (for example no `GIT_TOKEN`), show me `openPrUrl` (it opens the PR page with the text filled in) and the full title and description in copy-ready blocks. Post the PR link to JIRA only after I confirm the PR exists.
8. Post the PR URL to JIRA via `jira_add_comment` (category `prCreated`). Leave Jira status transitions to the Developer.
