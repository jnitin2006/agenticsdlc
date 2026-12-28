# Configuration Guide (`sdlc.config.json`)

[`sdlc.config.json`](../sdlc.config.json) makes this Agentic SDLC 100% generic across any Salesforce org, Git host, and Jira instance. Schema validation & autocomplete are provided by [`sdlc.config.schema.json`](../sdlc.config.schema.json).

## Adopting for Any Project

### Brownfield (Existing Org / Legacy Codebase)
```powershell
pwsh -File scripts/Initialize-SDLC.ps1 -Mode brownfield -ProjectName "My Existing Org"
```
Key preset defaults:
- `project.mode`: `"brownfield"`
- Reuse-first scanning enabled including org metadata check
- `git.baseBranch`: `"master"`, `git.targetPrBranch`: `"develop"`
- `salesforce.testLevel`: `"RunSpecifiedTests"`, `minimumCodeCoverage`: `85`
- Strict coexistence awareness (legacy triggers, Flows, Workflows, Process Builders, Aura/VF, Profiles)

### Greenfield (New Org / New Package)
```powershell
pwsh -File scripts/Initialize-SDLC.ps1 -Mode greenfield -ProjectName "New Salesforce Build"
```
Key preset defaults:
- `project.mode`: `"greenfield"`
- `salesforce.defaultOrgType`: `"scratch"`, `git.baseBranch`: `"main"`
- `salesforce.testLevel`: `"RunLocalTests"`, `minimumCodeCoverage`: `90`
- Clean layered architecture, Permission Set-first baseline, Named Credentials day one

---

## Section Reference

| Section | Key Fields | Purpose |
|---------|-----------|---------|
| `project` | `name`, `mode` (`brownfield` \| `greenfield`) | Controls architect/developer/review strategies |
| `salesforce` | `targetOrgAlias`, `devHubAlias`, `apiVersion`, `sourcePaths`, `manifestPath`, `protectedOrgAliases`, `testLevel`, `minimumCodeCoverage`, `codeAnalyzer`, `reuseScan`, `namingConventions` | Org targeting, safety blocks, naming, reuse scan, verification gates |
| `git` | `provider`, `remoteName`, `baseBranch`, `baseBranchTemplate`, `targetPrBranch`, `promotionBranchTemplate`, `promotionBranchRules`, `branchTypeMap`, `lowercaseBranchNames`, `slugMaxLength`, `protectedBranches`, `featureBranchTemplate`, `commitMessageTemplate`, `prTitleTemplate`, `allowForcePush`, `blockedStagePatterns` | Generic Git host, dynamic branch/promotion templates & conditional rules |
| `jira` | `deploymentType` (`cloud` \| `server` \| `datacenter`), `baseUrl`, `projectKey`, `apiVersion`, `acceptanceCriteriaFields`, `commentPrefixes`, `transitions`, `autoTransitionOnStart`, `autoTransitionOnPr`, `autoCommentChangeLog` | Generic Jira Cloud/Server mapping & workflow automation |
| `workflow` | `requireNoOpenQuestionsBeforeBranching`, `requirePullConfirmation`, `requirePlanApprovalBeforeCoding`, `requireChangesApprovalBeforePr`, `preferReuseBeforeNew`, `stateFilePath`, `enforceSecurityGate` | Mandatory human-in-the-loop gates & state tracking |
| `security` | `requireWithSharing`, `requireCrudFlsEnforcement`, `preferUserMode`, `blockProfileEditsByDefault`, `preferPermissionSets`, `blockHardcodedSecrets`, `blockHardcodedIds`, `allowWithoutSharingOnlyWithJustification`, `requireRunAsPermissionTests` | Non-negotiable security policy toggles |

## Customizing Acceptance Criteria Field in Jira
Different teams store Acceptance Criteria in different Jira custom fields. Update:
```json
"acceptanceCriteriaFields": ["Acceptance Criteria", "customfield_10016", "customfield_12345"]
```
If none of those fields are populated on an issue, `jira-mcp` automatically extracts the `Acceptance Criteria` section from the issue description!

## Dynamic Feature & Promotion Branch Templates
Instead of hardcoded branch names, `git-mcp` resolves `baseBranch`, `featureBranch`, and `promotionBranch` (PR target) dynamically from Jira metadata via `git_resolve_branch_names`, `git_create_feature_branch`, and `git_create_pull_request`:

- **Available tokens:** `{branchType}`, `{jiraId}`, `{jiraIdLower}`, `{projectKey}`, `{projectKeyLower}`, `{issueNumber}`, `{issueType}`, `{slug}`, `{fixVersion}`, `{release}`, `{env}`, `{date}`, `{dateIso}`, `{year}`, `{month}`, `{day}`, `{user}`, `{gitUser}` (auto-read from `GIT_COMMIT_NAME` / `GIT_USERNAME` / `git config user.name`), `{baseBranch}`.
- **`featureBranchTemplate` (default):** `"feature/feature-{projectKey}-{issueNumber}-{gitUser}"`
- **`promotionBranchTemplate` (default):** `"promotion/promotion-{projectKey}-{issueNumber}-{gitUser}"`
- **`branchTypeMap`:** Maps Jira `issueType` to `{branchType}` (e.g., `Story` → `feature`, `Bug` → `bugfix`, `Hotfix` → `hotfix`).
- **`promotionBranchRules`:** Optional ordered conditional rules evaluated before `promotionBranchTemplate` (empty `[]` by default so every story uses `promotionBranchTemplate`).
- **`targetPrBranch`:** Safe fallback when no rule/template matches or required dynamic tokens are empty.

Example outcome with default config (JIRA ID `CRM-5756756`, Git user `Nitin`):
| Item | Generated Branch Name |
|---|---|
| Feature branch | `feature/feature-CRM-5756756-Nitin` |
| Promotion / PR branch | `promotion/promotion-CRM-5756756-Nitin` |
