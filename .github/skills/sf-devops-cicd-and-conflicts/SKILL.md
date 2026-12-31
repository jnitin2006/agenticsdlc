---
name: sf-devops-cicd-and-conflicts
description: Use when managing Salesforce CI/CD pipelines, DevOps Center work items/promotions, resolving Salesforce metadata XML merge conflicts, configuring test suites, and triaging test failures.
---

# Salesforce DevOps, CI/CD Pipelines & Conflict Resolution

## 1. Branch Promotion Model
Keep branch mapping generic via `branches` and `environments` in `sdlc.config.json` (see `docs/CONFIG-GUIDE.md`): feature branches are cut from `branches.createFeatureBranchesFrom` and PR into `branches.featurePullRequestTarget`; later environments are promoted per `environments[].promotion` (for `method: "releaseBranch"`, a release branch cut from `createReleaseBranchFrom` with approved cherry-picks from `cherryPickCommitsFrom`, then a PR to the environment branch). Each environment may map to a Salesforce org (`salesforceOrgUrl`, preferred, and/or `salesforceOrgAlias`); with `deployBeforePush` the change must deploy successfully there before commit/push.
- **Never commit directly** to environment branches or other protected branches (`master`, `main`, `release`, `production`).
- Validate every PR with: dry-run deploy, Apex tests (coverage ≥ `minimumCodeCoverage`), LWC Jest tests, Code Analyzer, and secret scan.
- Whether using **Salesforce DevOps Center**, GitHub Actions, GitLab CI, Bitbucket Pipelines, or Azure Pipelines, keep PRs small and scoped to one JIRA story.

## 2. Resolving Salesforce Metadata XML Merge Conflicts
Common conflict hotspots in Salesforce repos:
1. **Profiles / Permission Sets**: NEVER blindly accept "ours" or "theirs" — carefully merge individual `<fieldPermissions>`, `<objectPermissions>`, `<classAccesses>` blocks while keeping least privilege and checking XML tag ordering.
2. **Flows (`*.flow-meta.xml`)**: Re-retrieve or compare flow element `connector` links carefully! Broken connectors or duplicate element names fail validation. Keep Flow XML clean by validating with `--dry-run`.
3. **FlexiPages / Layouts**: Check component `<identifier>` uniqueness and region order; confirm no admin changes from target branch were dropped.
4. **Custom Labels / Global Value Sets**: Combine unique entries and preserve existing API names.
5. **Apex / LWC**: Resolve logic conflicts manually, re-run **both** unit tests impacted by each side of the merge!

Always verify **zero leftover conflict markers** (`<<<<<<<`, `=======`, `>>>>>>>`) and run a dry-run deploy after resolving conflicts.

In this kit, conflicts with an environment branch are found **before** deploy, push and PR (`MERGE CONFLICT`, listing the files; `mcp-servers/shared/deploy-plan.js`). The developer resolves them by merging the latest environment branch into the feature branch (`docs/SETUP-GUIDE.md` section F4); help them combine the two changes in each file, but never run the merge or the merge commit yourself.

## 3. Test Suites & Failure Triage
- Group regression tests into focused **Apex Test Suites** (`sf apex run test --suite-names <suite>`) aligned with functional domains for fast CI feedback.
- When triaging pipeline test failures, classify cleanly:
  1. **Regression caused by this PR** → fix in branch.
  2. **Environment/data drift** (missing CMDT, license, stale sandbox) → document & fix environment setup.
  3. **Flaky test** (timing/order/date assumption, `SeeAllData=true`) → stabilize root cause or open follow-up JIRA bug.
  4. **Pre-existing failure on target branch** → flag explicitly with evidence (never hide by disabling tests!).

## 4. Related Skills
- `sf-metadata-deploy-retrieve`, `sf-apex-testing`, `sf-code-analyzer-and-apexguru`, `sf-sdlc-workflow`, `sf-packaging-2gp-and-post-install`.
