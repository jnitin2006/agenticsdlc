# Configuration Guide (`sdlc.config.json`)

[`sdlc.config.json`](../sdlc.config.json) makes this Agentic SDLC generic across any Salesforce org, Git host, and Jira instance. Schema validation & autocomplete are provided by [`sdlc.config.schema.json`](../sdlc.config.schema.json). Run `python scripts/validate_config.py` after editing it.

## Adopting for Any Project

```powershell
# Brownfield: feature branches from main -> PR to qa (no org); releases qa -> main deploy to my-dev-sandbox
pwsh -File scripts/Initialize-SDLC.ps1 -Mode brownfield -ProjectName "My Existing Org" `
  -BaseBranch main -TargetPrBranch qa -ReleaseOrgAlias my-dev-sandbox

# Greenfield with the same shape
pwsh -File scripts/Initialize-SDLC.ps1 -Mode greenfield -ProjectName "New Salesforce Build"
```

| Preset | `project.mode` | `testLevel` | `minimumCodeCoverage` |
|--------|----------------|-------------|-----------------------|
| brownfield | `brownfield` (reuse-first, minimal blast radius) | `RunSpecifiedTests` | `85` |
| greenfield | `greenfield` (clean layered architecture) | `RunLocalTests` | `90` |

`-TargetOrgAlias` sets the org of the feature-target stage, `-ReleaseOrgAlias` the org of the release stage, `-TargetTestLevel` / `-ReleaseTestLevel` their Apex test levels, and `-ReleaseBranchTemplate` the release branch name.

---

## Section Reference

| Section | Key Fields | Purpose |
|---------|-----------|---------|
| `project` | `name`, `mode` (`brownfield` \| `greenfield`) | Controls architect/developer/review strategies |
| `pipeline` | `baseBranch`, `featureBranchTemplate`, `lowercaseBranchNames`, `featureTarget`, `stages[]` (+ optional `slugMaxLength`, `branchTypeMap`) | Branch → org delivery pipeline: where feature branches start, where their PRs go, how later stages are promoted, and which org each stage deploys to |
| `salesforce` | `apiVersion`, `sourcePaths`, `protectedOrgAliases`, `testLevel`, `minimumCodeCoverage`, `codeAnalyzer` (`enabled`, `failOnSeverity`) | Source layout, safety blocks and verification gates |
| `git` | `provider`, `apiUrl`, `remoteName`, `commitMessageTemplate`, `prTitleTemplate` (+ optional `protectedBranches`, `blockedStagePatterns`, `azureDevOpsOrg/Project`, `timeoutMs`) | Git host and message templates |
| `jira` | `deploymentType` (`cloud` \| `server` \| `datacenter`), `baseUrl`, `authType`, `projectKey`, `allowedProjectKeys`, `updatableFields`, `acceptanceCriteriaFields`, `commentPrefixes` (+ optional `apiVersion`, `timeoutMs`, `allowHttp`) | Jira connection and project scoping |
| `workflow` | `requireNoOpenQuestionsBeforeBranching`, `requirePullConfirmation`, `requirePlanApprovalBeforeCoding`, `requireChangesApprovalBeforePr`, `enforceGatesInTools`, `stateFilePath`, `auditLogPath` | Mandatory human-in-the-loop gates (enforced by the git MCP tools via the state file) and the tool-call audit log |

Security policy (sharing, CRUD/FLS, Permission-Set-first, no hardcoded IDs/secrets) is **not** a config toggle: it is always on, enforced through the constitution ([AGENTS.md](../AGENTS.md)), the instructions, skills and the security reviewer.

## Pipeline

```json
"pipeline": {
  "baseBranch": "main",
  "featureBranchTemplate": "feature/feature-{projectKey}-{issueNumber}-{gitUser}",
  "lowercaseBranchNames": false,
  "featureTarget": "qa",
  "stages": [
    { "name": "qa",   "branch": "qa",   "orgAlias": "" },
    { "name": "main", "branch": "main", "orgAlias": "demo_sf_dev", "testLevel": "RunSpecifiedTests",
      "promoteVia": { "type": "release", "createFrom": "main", "cherryPickFrom": "qa",
                      "branchTemplate": "release/{targetBranch}-{date}-{time}" } }
  ]
}
```

- **Feature flow:** feature branch from `baseBranch` → PR to `featureTarget` (a stage name or branch; defaults to the first stage).
- **Stages:** each has a `name`, a Git `branch`, and an optional Salesforce `orgAlias` (empty = the stage has no org; dry-runs are reported as SKIPPED). Stage branches are always protected and are the **only** allowed PR targets.
- **`requireDeploy`** (per stage, default `true` when `orgAlias` is set): before committing, pushing, or opening a PR toward that stage, the change must have deployed successfully to the stage org with `pwsh -File scripts/Invoke-SFVerify.ps1 [-TargetBranch <stage>] -Deploy`. The script records the deploy and a fingerprint of the source under `salesforce.sourcePaths`; any edit afterwards requires a new deploy. Push/PR also require the branch to be checked out with no uncommitted changes under `sourcePaths`, so what is pushed is exactly what was deployed. Set `"requireDeploy": false` to only dry-run.
- **`testLevel`** (per stage, optional; needs `orgAlias`): Apex test level for dry-runs and deploys to that stage org — `NoTestRun`, `RunSpecifiedTests`, `RunLocalTests` or `RunAllTestsInOrg`. Defaults to `salesforce.testLevel`. `Invoke-SFVerify.ps1` uses it and records it with the deploy; the deploy check rejects a deploy that ran a weaker level than the stage requires (a stronger one is fine). With `RunSpecifiedTests`, pass `-TestClasses`; without them the script runs `RunLocalTests` instead. Production-like orgs should never be stage orgs (they belong in `protectedOrgAliases`).
- **`promoteVia`** (optional): `{ "type": "pr" }` (default) or `{ "type": "release", ... }`. A release stage only accepts PRs from its release branches, which `git_create_release_branch` cuts from `createFrom` (default: the stage branch) and fills with developer-approved cherry-picks from `cherryPickFrom` (default: the previous stage). Run it with `/sdlc-release`.
- **`branchTemplate`** for release branches must start with a fixed folder (for example `release/`). Default: `release/{targetBranch}-{date}-{time}` → `release/main-20250601-0905`. `{date}`/`{time}` are UTC. Release tokens: `{targetBranch}`, `{stage}`, `{orgAlias}`, `{date}`, `{dateIso}`, `{time}`, `{year}`, `{month}`, `{day}`.
- **Validation** (MCP server and `validate_config.py`): unique stage names and branches, `featureTarget` must exist and not be a release stage, `requireDeploy` and `testLevel` need an org, `testLevel` must be a valid level, and a stage `orgAlias` must not be in `salesforce.protectedOrgAliases`.

### Feature branch template tokens
`{branchType}`, `{jiraId}`, `{jiraIdLower}`, `{projectKey}`, `{projectKeyLower}`, `{issueNumber}`, `{issueType}`, `{slug}`, `{fixVersion}`, `{release}`, `{env}`, `{date}`, `{dateIso}`, `{time}`, `{year}`, `{month}`, `{day}`, `{user}`, `{gitUser}` (auto-read from `GIT_COMMIT_NAME` / `GIT_USERNAME` / `git config user.name`). `branchTypeMap` maps Jira `issueType` to `{branchType}` (default: `Bug`/`Defect` → `bugfix`, `Hotfix` → `hotfix`, else `feature`).

Example (JIRA ID `CRM-5756756`, Git user `jdoe`, default config): feature branch `feature/feature-CRM-5756756-jdoe` → PR to `qa`.

### Legacy configs (no `pipeline`)
Configs without a `pipeline` section keep working: `git.baseBranch`, `git.featureBranchTemplate`, `git.branchTypeMap`, `git.targetPrBranch`, `git.promotionBranchTemplate`, `git.promotionBranchRules`, `git.autoCreatePromotionBranch`, and `salesforce.targetOrgAlias` are still read. When `pipeline` is present, those keys are ignored.

## Guardrail Settings You Should Know About

- **`git.protectedBranches` and `git.blockedStagePatterns` are additive.** Your values are merged into a built-in baseline (protected: `master`, `main`, `production`, `prod`, `release`, plus every pipeline stage branch; blocked files: `.env*`, `*.pem`, `*.key`, `*.pfx`, `*.p12`, `*.jks`, `*.keystore`, `*.crt`, `*.cer`, `id_rsa*`, `id_ed25519*`, `id_ecdsa*`, `.npmrc`, `.netrc`, `authurl.txt`, `sfdx-auth*.json`, `credentials*.json`, `secrets*.json`, `*.tfvars`). Config can add to them but never remove entries.
- **Host allow-list is not in this file.** `git.apiUrl` and `jira.baseUrl` must point at an allowed host. Defaults cover the SaaS endpoints (`api.github.com`, `gitlab.com`, `*.atlassian.net`, `dev.azure.com`, …); add self-hosted hosts via `SDLC_ALLOWED_HOSTS` in your git-ignored `.env`.
- **`jira.allowedProjectKeys`** (default: `[projectKey]`) limits issue keys, JQL and issue creation; **`jira.updatableFields`** limits what `jira_update_issue` can change.
- **`workflow.enforceGatesInTools`** (default `true`) makes the git write tools check `approvedGates` (and, for stages with `requireDeploy`, the recorded deployment) in `workflow.stateFilePath`; **`workflow.auditLogPath`** sets the JSONL audit log (inside the project root; `SDLC_AUDIT_LOG` overrides).
- **Agent-guided only** (not enforced by MCP code): `git.commitMessageTemplate`, `git.prTitleTemplate`, `salesforce.codeAnalyzer` and `salesforce.minimumCodeCoverage` (applied by `Invoke-SFVerify.ps1`). Test levels (`salesforce.testLevel` / stage `testLevel`) are applied by `Invoke-SFVerify.ps1` and checked by the deploy gate. See the README (§8).
- Because `sdlc.config.json` controls these guardrails, it is listed in `.github/CODEOWNERS` — require owner review for any change to it.

## Customizing Acceptance Criteria Field in Jira
Different teams store Acceptance Criteria in different Jira custom fields. Update:
```json
"acceptanceCriteriaFields": ["Acceptance Criteria", "customfield_10016", "customfield_12345"]
```
If none of those fields are populated on an issue, `jira-mcp` automatically extracts the `Acceptance Criteria` section from the issue description.
