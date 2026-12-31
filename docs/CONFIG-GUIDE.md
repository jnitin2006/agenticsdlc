# Settings Guide — `sdlc.config.json`

This guide explains **every setting** in [`sdlc.config.json`](../sdlc.config.json), and shows step by step how to add, change or remove a sandbox or a branch.

- New to the kit? Read [1. The big picture](#1-the-big-picture) first.
- Just want to add or remove a sandbox? Go to [4. Recipes](#4-recipes).

---

## Contents

- [1. The big picture](#1-the-big-picture)
- [2. Which file do I change?](#2-which-file-do-i-change)
- [3. Every setting](#3-every-setting)
  - [3.1 `project`](#31-project)
  - [3.2 `branches`](#32-branches)
  - [3.3 `environments`](#33-environments)
  - [3.4 `salesforce`](#34-salesforce)
  - [3.5 `git`](#35-git)
  - [3.6 `jira`](#36-jira)
  - [3.7 `workflow`](#37-workflow)
  - [3.8 Advanced settings (not in the file by default)](#38-advanced-settings-not-in-the-file-by-default)
  - [3.9 Rules the kit checks](#39-rules-the-kit-checks)
  - [3.10 Branch name tokens](#310-branch-name-tokens)
- [4. Recipes](#4-recipes)
  - [4.1 Before and after any change](#41-before-and-after-any-change)
  - [4.2 See the current environments](#42-see-the-current-environments)
  - [4.3 Add a sandbox (new environment)](#43-add-a-sandbox-new-environment)
  - [4.4 Remove an environment](#44-remove-an-environment)
  - [4.5 Give an environment a sandbox, change it, or remove it](#45-give-an-environment-a-sandbox-change-it-or-remove-it)
  - [4.6 Change where feature PRs go](#46-change-where-feature-prs-go)
  - [4.7 Choose where cherry-picks come from](#47-choose-where-cherry-picks-come-from)
  - [4.8 Choose the Apex test level](#48-choose-the-apex-test-level)
  - [4.9 Turn "deploy before push" on or off](#49-turn-deploy-before-push-on-or-off)
  - [4.10 Rename a branch or change branch names](#410-rename-a-branch-or-change-branch-names)
- [5. Ready-made examples](#5-ready-made-examples)
- [6. Upgrading an old settings file](#6-upgrading-an-old-settings-file)

---

## 1. The big picture

The settings file answers four questions:

| Question | Section |
|----------|---------|
| Where do feature branches start, and where do their Pull Requests (PRs) go? | `branches` |
| Which places does code move through (for example `qa` → `main`), and which Salesforce sandbox belongs to each? | `environments` |
| Which Salesforce folders, test level and safety rules apply? | `salesforce` |
| How do we talk to Git and Jira, and which approvals are required? | `git`, `jira`, `workflow` |

An **environment** is one step in your delivery path. Each environment has:

- a **Git branch** (for example `qa`), and
- optionally a **Salesforce sandbox** (its Salesforce CLI alias, for example `qa_sandbox`).

The list of environments is **in order**: the first is where code arrives first, the last is the final one.

There are two ways code can arrive in an environment (`promotion.method`):

| Method | What happens | Typical use |
|--------|--------------|-------------|
| `pullRequest` (default) | Feature branches open a PR straight into this environment's branch. | The first environment, for example `qa` or `develop`. |
| `releaseBranch` | Feature branches may **not** PR here. Instead `/sdlc-release` creates a release branch and copies in (cherry-picks) only the commits you approve from an earlier environment, then opens a PR. | Later environments, for example `uat` or `main`. |

The kit's own settings look like this:

```mermaid
flowchart LR
    M[(main)] -- "1. create feature branch" --> F[feature/CRM-123-add-account-rating]
    F -- "2. PR" --> Q[(qa<br/>no sandbox)]
    M -- "3. create release branch" --> R[release/qa-main-2025-06-01-0905]
    Q -. "4. cherry-pick approved commits" .-> R
    R -- "5. deploy to demo_sf_dev, then PR" --> M2[(main<br/>sandbox: demo_sf_dev)]
```

```json
"branches": {
  "createFeatureBranchesFrom": "main",
  "featurePullRequestTarget": "qa"
},
"environments": [
  { "name": "qa", "branch": "qa" },
  {
    "name": "main",
    "branch": "main",
    "salesforceOrgAlias": "demo_sf_dev",
    "apexTestLevel": "RunSpecifiedTests",
    "promotion": {
      "method": "releaseBranch",
      "createReleaseBranchFrom": "main",
      "cherryPickCommitsFrom": "qa",
      "releaseBranchName": "release/{source}-{target}-{dateIso}-{time}"
    }
  }
]
```

Read it as: *"Feature branches start from `main` and open PRs into `qa`. `qa` has no sandbox. To release, create a branch from `main`, cherry-pick the approved commits from `qa`, deploy it to `demo_sf_dev` (running the specified Apex tests), then open a PR into `main`."*

---

## 2. Which file do I change?

| File | What it is | Change it? |
|------|------------|------------|
| [`sdlc.config.json`](../sdlc.config.json) | The **live** settings. The only file the agents, MCP servers and scripts read. | **Yes.** Through a reviewed PR (it is code-owner protected). |
| [`config/presets/brownfield.sdlc.config.json`](../config/presets/brownfield.sdlc.config.json), [`greenfield.sdlc.config.json`](../config/presets/greenfield.sdlc.config.json) | Starting templates. Only read by [`Initialize-SDLC.ps1`](../scripts/Initialize-SDLC.ps1) when it creates a new settings file. | Rarely: only to change the defaults every **new** project starts with. |
| [`sdlc.config.schema.json`](../sdlc.config.schema.json) | Describes every setting. VS Code uses it to show help when you hover over a setting and to underline mistakes. | No. It changes only when the kit gains a new setting. |
| `sdlc.config.json.bak` | Backup written by the setup wizard. Git-ignored, has no effect. | No. Copy values back if you need them, then delete it. |

The two presets differ only in these values:

| Setting | Brownfield (existing org) | Greenfield (new org) |
|---------|---------------------------|----------------------|
| `project.mode` | `brownfield` | `greenfield` |
| `salesforce.defaultApexTestLevel` | `RunSpecifiedTests` | `RunLocalTests` |
| `salesforce.minimumCodeCoverage` | `85` | `90` |

> **Re-running the setup wizard replaces `sdlc.config.json`.** Hand edits are kept only in the `.bak` copy (and `-Force` skips that copy). To change an existing project, edit `sdlc.config.json` or use [`Edit-SDLCEnvironment.ps1`](../scripts/Edit-SDLCEnvironment.ps1).

**Secrets never go in this file.** Tokens and emails live in VS Code secure storage, `.env` or environment variables ([Setup Guide Part C](./SETUP-GUIDE.md#part-c--per-developer-setup-everyone)).

---

## 3. Every setting

In the tables:

- **Enforced** — program code blocks anything that breaks the setting.
- **Guidance** — the agents follow it; your reviews and CI confirm it.
- A setting you leave out uses its **default**.

### 3.1 `project`

| Setting | Allowed values | Default | Enforced? | What it does |
|---------|----------------|---------|-----------|--------------|
| `name` | text | `"Your Salesforce Project"` | — | Display name shown in reports. |
| `mode` | `brownfield` \| `greenfield` | `brownfield` | Guidance | **brownfield**: the org already has code; reuse first and keep changes small. **greenfield**: a new org; set up clean structure and naming. |

### 3.2 `branches`

Where feature branches start, where their PRs go, and how they are named. All **enforced** by the Git MCP server.

| Setting | Allowed values | Default | What it does | Change it when… |
|---------|----------------|---------|--------------|-----------------|
| `createFeatureBranchesFrom` | branch name (**required**) | — | Every feature branch is created from the latest copy of this branch. | Your team starts work from another branch, for example `develop`. |
| `featurePullRequestTarget` | an environment `name` or `branch` | the first environment | The environment feature PRs go into. Must use `promotion.method` `pullRequest`. | You want feature PRs to land somewhere else, for example `develop` instead of `qa`. |
| `lowercaseBranchNames` | `true` \| `false` | `true` | `true` turns generated feature and release branch names into lower case (`CRM-12` → `crm-12`). | Your Git host or team standard needs a particular case. |
| `featureBranchName.pattern` | text with [tokens](#310-branch-name-tokens) | `{branchType}/{jiraId}-{slug}` | How feature branch names are built, for example `feature/CRM-123-add-account-rating`. | Your team has its own naming standard. |
| `featureBranchName.branchTypeByIssueType` | object: Jira issue type → word | `{ "default": "feature" }` | Fills the `{branchType}` token from the Jira issue type, for example `{ "Story": "feature", "Bug": "bugfix", "Task": "chore", "default": "feature" }`. `default` is used for any type not listed. | You want different prefixes per issue type. |
| `featureBranchName.maxSlugLength` | number 10–120 | `48` | Longest length of the `{slug}` token (the shortened Jira summary). | Branch names are too long or too short. |

### 3.3 `environments`

The ordered list of places code moves through. **Required**, at least one. All **enforced** by the Git MCP server. Each environment branch is automatically **protected** (nobody may commit or push to it directly) and environment branches are the **only** allowed PR targets.

**Settings of each environment**

| Setting | Allowed values | Default | What it does |
|---------|----------------|---------|--------------|
| `name` | text (**required**, unique) | — | Short name used in commands and messages, for example `qa`, `uat`, `prod`. |
| `branch` | branch name (**required**, unique) | — | The Git branch of this environment. Must already exist on the Git host. |
| `salesforceOrgUrl` | the org's web address, or leave out | none | **Recommended.** The sandbox that belongs to this environment, by its address (My Domain URL), for example `https://yourcompany--qa.sandbox.my.salesforce.com`. It is the same for every developer, so each person can give their login any alias they like. The kit finds your login for this address and refuses to deploy if your alias points at another org. The Lightning address (`…lightning.force.com`) is accepted too. Must **not** be in `salesforce.protectedOrgUrls`. See [4.5](#45-give-an-environment-a-sandbox-change-it-or-remove-it). |
| `salesforceOrgAlias` | Salesforce CLI alias, or leave out | none | Older way to name the sandbox, as shown by `sf org list`. Aliases are **personal nicknames**, so with only an alias every developer must use exactly this alias, and the kit cannot tell which org it really points to. When `salesforceOrgUrl` is also set, the URL decides and this alias is only the default login to try. Leave both out (or `""`) when the environment has no sandbox; deploy checks are then reported as SKIPPED. Must **not** be one of `salesforce.protectedOrgAliases`. |
| `deployBeforePush` | `true` \| `false` | `true` when the environment has a sandbox (`salesforceOrgUrl` or `salesforceOrgAlias`) | `true`: a change headed for this environment must **deploy successfully to its sandbox** (`Invoke-SFVerify.ps1 -Deploy`) before it can be committed, pushed or opened as a PR. `false`: only a dry-run (validation) is done. Needs a sandbox. |
| `apexTestLevel` | `NoTestRun` \| `RunSpecifiedTests` \| `RunLocalTests` \| `RunAllTestsInOrg` | `salesforce.defaultApexTestLevel` | The Apex tests run when deploying or validating against this sandbox. Needs a sandbox. See [4.8](#48-choose-the-apex-test-level). |
| `promotion` | object | `{ "method": "pullRequest" }` | How code arrives in this environment. See below. |

**Settings inside `promotion`**

| Setting | Allowed values | Default | What it does |
|---------|----------------|---------|--------------|
| `method` | `pullRequest` \| `releaseBranch` | `pullRequest` | **pullRequest**: feature branches open PRs straight into this environment. **releaseBranch**: only release branches made by `/sdlc-release` may open PRs here. |
| `createReleaseBranchFrom` | branch name | this environment's `branch` | *releaseBranch only.* The branch the release branch is created from. |
| `cherryPickCommitsFrom` | branch name | the **previous** environment's branch (**required** for the first environment) | *releaseBranch only.* The branch whose waiting commits are offered for cherry-picking. |
| `releaseBranchName` | text with [tokens](#310-branch-name-tokens) | `release/{targetBranch}-{date}-{time}` | *releaseBranch only.* How release branch names are built. Must start with a fixed folder such as `release/`, and each release environment needs a **different fixed start** (the part before the first date/time token, after the environment tokens are filled in). `release/{source}-{target}-{dateIso}-{time}` works for any number of environments (`release/qa-uat-…`, `release/uat-main-…`). |

### 3.4 `salesforce`

| Setting | Allowed values | Default | Enforced? | What it does |
|---------|----------------|---------|-----------|--------------|
| `apiVersion` | text, for example `"67.0"` | `"67.0"` | Guidance | API version for new metadata files. |
| `sourcePaths` | list of folders (**required**) | `["force-app/main/default"]` | Enforced | Your Salesforce source folders. The deploy fingerprint uses **all** of them, so any later edit needs a new deploy. What `-Deploy` and the dry run send depends on `deployScope`. Code Analyzer uses only the **first** folder unless you pass `-SourceDir`. `Scan-SalesforceReuse.ps1` scans all of them. |
| `deployScope` | `changedOnly` \| `all` | `changedOnly` | Enforced | What `-Deploy` and the dry run send to a sandbox. `changedOnly`: only the components your branch changes, **merged with the latest environment branch**, after checking that no one else's unmerged work in the org would be overwritten. Use it whenever several developers share a sandbox. `all`: every `sourcePaths` folder from your computer (old behaviour; can overwrite teammates' work, so the checker warns). Merge conflicts block in both cases. See [4.9](#49-turn-deploy-before-push-on-or-off). |
| `protectedOrgAliases` | list of aliases | `["prod", "production"]` | Enforced | Org aliases the kit must **never** deploy to or validate against. An environment that uses one of these aliases is a settings error. Aliases are personal, so this only catches people who use these exact names; list the addresses in `protectedOrgUrls` too. |
| `protectedOrgUrls` | list of org web addresses | `[]` | Enforced | Orgs the kit must **never** deploy to or validate against, **whatever alias** a developer uses for them. Put UAT and any org owned by the release team here, for example `["https://yourcompany--uat.sandbox.my.salesforce.com", "https://yourcompany.my.salesforce.com"]`. An environment that uses one of these addresses is a settings error. **Production orgs are always refused**, even when not listed (see [4.9](#49-turn-deploy-before-push-on-or-off)). |
| `defaultApexTestLevel` | `NoTestRun` \| `RunSpecifiedTests` \| `RunLocalTests` \| `RunAllTestsInOrg` | `RunLocalTests` | Enforced | Apex test level for every environment that does not set its own `apexTestLevel`. |
| `minimumCodeCoverage` | whole number 0–100 | `85` | Guidance | Apex code coverage the agent must reach before you approve changes. The verify script does **not** measure it; the agent checks it from the test run (for example `sf apex run test --code-coverage --target-org <alias>`), and your CI can enforce it. |
| `codeAnalyzer.enabled` | `true` \| `false` | `true` | Enforced (verify script) | Runs Salesforce Code Analyzer during verification when the plugin is installed (otherwise reported as SKIPPED). |
| `codeAnalyzer.failOnSeverity` | number 1–5 | `2` | Enforced (verify script) | Verification **fails** when Code Analyzer finds an issue at this severity or worse (1 = Critical, 2 = High, 3 = Moderate, 4 = Low, 5 = Info). |

### 3.5 `git`

| Setting | Allowed values | Default | Enforced? | What it does |
|---------|----------------|---------|-----------|--------------|
| `provider` | `auto` \| `github` \| `gitlab` \| `bitbucket` \| `bitbucket-server` \| `azure-devops` \| `generic` | `auto` | Enforced | Your Git host. `auto` works it out from the remote URL. `generic` means "no PR API": the tool gives you the PR title and description to paste yourself. Without `GIT_TOKEN` you get a link to the new-PR page: GitHub and GitLab fill in the title and description, Bitbucket Cloud and Azure DevOps fill in only the branches, and Bitbucket Server gets no link (open the PR on the website and paste the text). |
| `commitMessageTemplate` | text, tokens `{jiraId}` `{summary}` | `{jiraId}: {summary}` | Guidance | Commit message format. The agent writes `{summary}` in plain words, for example `CRM-123: Show a rating on each account`. |
| `prTitleTemplate` | text, tokens `{jiraId}` `{summary}` | `{jiraId}: {summary}` | Guidance | Pull Request title format. The agent writes `{summary}` in plain words and starts the PR description with a plain-English part (see `templates/pull-request.md`). |

More Git settings (company-hosted Git, extra protected branches, timeouts) are in [3.8](#38-advanced-settings-not-in-the-file-by-default).

### 3.6 `jira`

| Setting | Allowed values | Default | Enforced? | What it does |
|---------|----------------|---------|-----------|--------------|
| `deploymentType` | `cloud` \| `server` \| `datacenter` | `cloud` | Enforced | Which kind of Jira you use. |
| `baseUrl` | URL without a trailing `/` | `""` | Enforced | Your Jira address. A personal `JIRA_BASE_URL` takes priority. Company-hosted addresses must be allowed ([Setup Guide C4](./SETUP-GUIDE.md#c4-company-hosted-jira-or-git-allow-your-hosts)). |
| `authType` | `auto` \| `basic` \| `bearer` | `auto` | Enforced | `auto`: Cloud uses email + API token (`basic`); Server/Data Center uses a personal access token (`bearer`). |
| `projectKey` | text, for example `CRM` | `""` | Enforced | Your main Jira project. |
| `allowedProjectKeys` | list | `[]` | Enforced | The only Jira projects the tools may read or write. Empty = just `projectKey`. If both are empty, any project is allowed (not recommended). |
| `updatableFields` | list of field names | `["summary", "description", "labels"]` | Enforced | The only fields `jira_update_issue` may change. |
| `acceptanceCriteriaFields` | list of field display names or IDs | `["Acceptance Criteria"]` | Enforced | Jira fields that hold Acceptance Criteria. Display names are matched without regard to case; IDs look like `customfield_12345` (find yours in Jira's custom field settings). If none has a value, the "Acceptance Criteria" section of the description is used. |
| `commentPrefixes` | object with `doubts`, `changeLog`, `verification`, `prCreated` | see the file | Enforced | Heading added to each kind of Jira comment, so they are easy to find. |

### 3.7 `workflow`

The four developer approvals ("gates") and whether the Git tools enforce them.

| Setting | Default | What it does |
|---------|---------|--------------|
| `requireNoOpenQuestionsBeforeBranching` | `true` | Gate 1: every open question is answered before a branch is created. |
| `requirePullConfirmation` | `true` | Gate 2: you confirm the pull result before a branch is created. |
| `requirePlanApprovalBeforeCoding` | `true` | Gate 3: you approve the plan before code is written and committed. |
| `requireChangesApprovalBeforePr` | `true` | Gate 4: you approve the finished changes before push and PR. |
| `enforceGatesInTools` | `true` | The Git tools themselves refuse to branch, commit, push or open a PR until the matching approvals (and, where needed, the deploy) are recorded. Keep it `true`. |

Setting one of the four `require…` settings to `false` switches that gate off.

| Tool | Needs |
|------|-------|
| `git_create_feature_branch` | Gates 1–2. Records the new branch and resets Gates 3–4. |
| `git_stage_and_commit` | Gates 1–3, the matching feature branch and, when the target environment has `deployBeforePush`, a recorded deploy. |
| `git_push_branch`, `git_create_pull_request` | Gates 1–4 (or the release approval on a release branch) and, when needed, a recorded deploy of exactly the current source. |
| `git_create_release_branch` | The release approval for the exact list of commits. |

### 3.8 Advanced settings (not in the file by default)

Most projects never need these, so they are left out of the file. Add them only when needed. Hover help in VS Code describes each one (they are marked **ADVANCED** in the schema).

| Setting | Default | When you need it |
|---------|---------|------------------|
| `git.apiUrl` | `""` | GitHub Enterprise, self-hosted GitLab, Bitbucket Server or Azure DevOps Server. Its host must be allowed ([Setup Guide C4](./SETUP-GUIDE.md#c4-company-hosted-jira-or-git-allow-your-hosts)). |
| `git.remoteName` | `origin` | Your Git remote has another name. |
| `git.protectedBranches` | none | **Extra** branches nobody may commit or push to directly. Added to the built-in list (`master`, `main`, `production`, `prod`, `release`) and every environment branch; the built-in ones can never be removed. |
| `git.blockedStagePatterns` | none | **Extra** file patterns that may never be staged. Added to the built-in list (`.env`, `.env.*`, `*.key`, `*.pem`, `*.pfx`, `*.p12`, `*.jks`, `*.keystore`, `*.crt`, `*.cer`, `id_rsa*`, `id_ed25519*`, `id_ecdsa*`, `.npmrc`, `.netrc`, `authurl.txt`, `sfdx-auth*.json`, `credentials*.json`, `secrets*.json`, `*.tfvars`). |
| `git.azureDevOpsOrg`, `git.azureDevOpsProject` | none | Only when an Azure DevOps remote URL cannot be read automatically. |
| `git.timeoutMs` | `30000` | Your Git host API is slow (1000–120000 ms). |
| `jira.apiVersion` | `auto` | Force Jira REST version `2` or `3` (`auto` = 3 for Cloud, 2 for Server/Data Center). |
| `jira.timeoutMs` | `30000` | Your Jira is slow (1000–120000 ms). |
| `jira.allowHttp` | `false` | Plain `http://` for a local test Jira only. Keep `false`. |
| `workflow.stateFilePath` | `.sdlc/state/current-story.json` | Store progress and approvals elsewhere (must stay inside the project). |
| `workflow.auditLogPath` | `.sdlc/logs/audit.jsonl` | Store the audit log elsewhere (must stay inside the project; `SDLC_AUDIT_LOG` can also move it). |

Personal overrides (environment variables such as `JIRA_TIMEOUT_MS` or `GIT_PROVIDER`) are listed in [Setup Guide D8](./SETUP-GUIDE.md#d8-environment-variables).

### 3.9 Rules the kit checks

`python scripts/validate_config.py` and `Edit-SDLCEnvironment.ps1` run the full checker (`mcp-servers/shared/config-validate.js`). The Git MCP server checks the branch and environment rules each time a tool runs, and refuses to act while they are broken. The full checker refuses the file when:

- a required section is missing (`version`, `project`, `salesforce`, `git`, `jira`, `workflow`), `branches.createFeatureBranchesFrom` is missing, there is no environment, `salesforce.sourcePaths` is empty, or `project.mode` is not `brownfield`/`greenfield`;
- two environments share a `name` or a `branch`;
- `featurePullRequestTarget` does not match an environment, or matches a `releaseBranch` environment;
- `deployBeforePush: true` or `apexTestLevel` is set on an environment without `salesforceOrgUrl` or `salesforceOrgAlias`;
- an `apexTestLevel` or `defaultApexTestLevel` is not one of the four values, or `deployScope` is not `changedOnly`/`all`;
- an environment uses an alias from `salesforce.protectedOrgAliases` or an address from `salesforce.protectedOrgUrls`;
- a `salesforceOrgUrl` or `protectedOrgUrls` entry is not a valid `https://` address;
- the first environment uses `releaseBranch` without `cherryPickCommitsFrom`;
- a `releaseBranchName` does not start with a fixed folder, or two release environments have overlapping fixed starts;
- `minimumCodeCoverage` is not a whole number 0–100, or `failOnSeverity` is not 1–5;
- old and new setting names are mixed in one file ([6](#6-upgrading-an-old-settings-file)).

It **warns** (but accepts the file) when old setting names are used, or when `deployScope` is `all`.

> The checker does not ask Git whether a branch exists. Create the branch on the Git host first.

### 3.10 Branch name tokens

**Feature branch tokens** (`branches.featureBranchName.pattern`):

| Token | Example (`CRM-5756756`, user Jane Doe) |
|-------|-----------------------------------------|
| `{jiraId}` / `{jiraIdLower}` | `CRM-5756756` / `crm-5756756` |
| `{projectKey}` / `{projectKeyLower}` | `CRM` / `crm` |
| `{issueNumber}` | `5756756` |
| `{issueType}` | `Story` |
| `{branchType}` | `feature` (from `branchTypeByIssueType`) |
| `{slug}` | `add-account-rating` (from the summary, at most `maxSlugLength`) |
| `{fixVersion}` / `{release}` | from the Jira fix version |
| `{env}` | an optional environment label passed by the agent |
| `{gitUser}` / `{user}` | `Jane-Doe` |
| `{date}` / `{dateIso}` / `{time}` | `20250601` / `2025-06-01` / `0905` (UTC) |
| `{year}` / `{month}` / `{day}` | `2025` / `06` / `01` |

`{gitUser}` is found in this order: the value passed by the agent, `GIT_COMMIT_NAME`, `GIT_USERNAME`, `git config user.name`, then your Windows user name. Spaces and illegal characters are cleaned up. Empty optional tokens disappear without leaving `//` or `--`.

**Release branch tokens** (`promotion.releaseBranchName`):

| Token | Meaning | Example (`uat` environment, cherry-picks from `qa`) |
|-------|---------|------------------------------------------------------|
| `{source}` | Name of the environment whose branch is `cherryPickCommitsFrom` (or that branch, if no environment uses it) | `qa` |
| `{sourceBranch}` | The `cherryPickCommitsFrom` branch | `qa` |
| `{target}` / `{stage}` | Name of the environment being released into | `uat` |
| `{targetBranch}` | Branch of the environment being released into | `uat` |
| `{orgAlias}` | Its `salesforceOrgAlias` | `uat_sandbox` |
| `{date}` / `{dateIso}` / `{time}` / `{year}` / `{month}` / `{day}` | Release time (UTC) | `20261229` / `2026-12-29` / `1722` |

To preview names before anything is created, ask the agent: *"Run `git_resolve_branch_names` for CRM-123"* or *"Run `git_preview_release` for main"*.

---

## 4. Recipes

### 4.1 Before and after any change

1. Make the change on a **feature branch** and open a PR, like any other change.
2. Finish or close any open release PR for an environment you are changing.
3. After editing, check the file:

   ```powershell
   python scripts/validate_config.py
   ```

4. After the PR is merged, every developer pulls it and **restarts the MCP servers** (**MCP: List Servers** → restart, or restart VS Code).
5. In Copilot Chat, *"Run `git_get_config`"* shows the settings the server is using, with all defaults filled in.

You can make the changes below **by hand** in `sdlc.config.json`, or with the helper script [`scripts/Edit-SDLCEnvironment.ps1`](../scripts/Edit-SDLCEnvironment.ps1). The helper checks the result with the same checker and only saves a valid file. Add `-WhatIf` to any command to preview it without saving. It needs PowerShell 7.3 or newer.

### 4.2 See the current environments

```powershell
pwsh -File scripts/Edit-SDLCEnvironment.ps1 -List
```

It shows where feature branches start and where their PRs go, then one line per environment: branch, sandbox, deploy-before-push, Apex test level and how changes arrive.

### 4.3 Add a sandbox (new environment)

Example: add **UAT** between `qa` and `main`.

```mermaid
flowchart LR
    F[feature branch] -- PR --> Q[(qa<br/>no sandbox)]
    Q -. cherry-pick .-> RU[release/qa-uat-...] -- PR --> U[(uat<br/>uat_sandbox)]
    U -. cherry-pick .-> RM[release/uat-main-...] -- PR --> M[(main<br/>demo_sf_dev)]
```

**Step 1 — Create the Git branch** on the Git host and protect it ([Setup Guide B4](./SETUP-GUIDE.md#b4-create-the-pipeline-branches-and-protect-them)):

```powershell
git fetch origin
git push origin origin/main:refs/heads/uat
```

**Step 2 — Log in to the sandbox.** Every developer who will deploy there logs in to its address once. The alias is their own choice:

```powershell
sf org login web --alias uat_sandbox --instance-url https://yourcompany--uat.sandbox.my.salesforce.com
```

**Step 3 — Add the environment.**

With the helper:

```powershell
pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Add -Name uat -Branch uat -OrgUrl https://yourcompany--uat.sandbox.my.salesforce.com -ApexTestLevel RunLocalTests `
  -ReleaseBranch -CherryPickFrom qa -ReleaseBranchName 'release/{source}-{target}-{dateIso}-{time}' -After qa
pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Update -Name main -CherryPickFrom uat
```

Or by hand — insert it in the right place in `environments` (order matters) and point `main` at it:

```json
"environments": [
  { "name": "qa", "branch": "qa" },
  {
    "name": "uat",
    "branch": "uat",
    "salesforceOrgUrl": "https://yourcompany--uat.sandbox.my.salesforce.com",
    "apexTestLevel": "RunLocalTests",
    "promotion": {
      "method": "releaseBranch",
      "cherryPickCommitsFrom": "qa",
      "releaseBranchName": "release/{source}-{target}-{dateIso}-{time}"
    }
  },
  {
    "name": "main",
    "branch": "main",
    "salesforceOrgAlias": "demo_sf_dev",
    "apexTestLevel": "RunSpecifiedTests",
    "promotion": {
      "method": "releaseBranch",
      "createReleaseBranchFrom": "main",
      "cherryPickCommitsFrom": "uat",
      "releaseBranchName": "release/{source}-{target}-{dateIso}-{time}"
    }
  }
]
```

**Step 4 — Update CI.** Add `uat` to `on.push.branches` in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

**Step 5 — Check, merge and restart** ([4.1](#41-before-and-after-any-change)). Then try `/sdlc-release` for `uat`: the preview shows the commits waiting in `qa` and a name like `release/qa-uat-2026-12-29-1722`.

> To add an environment that feature branches PR into directly, leave out `promotion` (and `-ReleaseBranch`).

### 4.4 Remove an environment

Example: remove `uat` again.

1. Merge or close every open PR into `uat` and from `release/qa-uat-…` branches.
2. Remove it:

   ```powershell
   pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Remove -Name uat
   ```

   The helper refuses while `uat` is still the `featurePullRequestTarget` or another environment uses it in `cherryPickCommitsFrom` / `createReleaseBranchFrom`. Fix those first (here: `-Update -Name main -CherryPickFrom qa`).

   **By hand:** delete its `{ … }` entry from `environments`, then search the file for `uat` and fix every reference:

   | Look at | What to do |
   |---------|-----------|
   | `branches.featurePullRequestTarget` | Point it at another `pullRequest` environment. |
   | `cherryPickCommitsFrom` / `createReleaseBranchFrom` of other environments | Point them at another branch (here `main` goes back to `"cherryPickCommitsFrom": "qa"`). |
   | `branches.createFeatureBranchesFrom` | Change it if it was `uat`. |
   | `git.protectedBranches` | Remove `uat` only if you added it there yourself. |

   If `cherryPickCommitsFrom` is left out, a release environment uses the branch of the environment **before** it, which may now be a different one.

3. Remove `uat` from `on.push.branches` in `.github/workflows/ci.yml`.
4. Check, merge and restart ([4.1](#41-before-and-after-any-change)).
5. Optional tidy-up: `sf org logout --target-org uat_sandbox --no-prompt` on each computer; remove branch protection; delete the branch (`git push origin --delete uat`) only after agreeing with your team — this cannot be undone on the remote.

### 4.5 Give an environment a sandbox, change it, or remove it

```powershell
# Give qa a sandbox by its address (deploy-before-push switches on automatically)
pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Update -Name qa -OrgUrl https://yourcompany--qa.sandbox.my.salesforce.com -ApexTestLevel RunSpecifiedTests

# Point qa at another sandbox
pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Update -Name qa -OrgUrl https://yourcompany--qa2.sandbox.my.salesforce.com

# Remove the sandbox but keep the environment (also removes apexTestLevel and deployBeforePush)
pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Update -Name qa -OrgUrl '' -OrgAlias ''
```

By hand: set or change `salesforceOrgUrl`. To remove the sandbox, delete `salesforceOrgUrl`, `salesforceOrgAlias`, `apexTestLevel` and `deployBeforePush` from that environment (the last two need a sandbox).

**Where to find the address:** open the sandbox in your browser and copy the start of the address bar up to `.com`, or run `sf org display --target-org <your alias>` and copy **Instance Url**. Sandbox addresses look like `https://<company>--<sandbox name>.sandbox.my.salesforce.com`. The address stays the same when a sandbox is refreshed.

**Why an address and not an alias:** an alias is a nickname each developer picks on their own computer (`sf org login web --alias …`). Two people can use the same alias for different orgs, so an alias alone cannot prove which org it is. With `salesforceOrgUrl` set, the kit asks the Salesforce CLI which org each login really points to, so `qa`, `my_qa` or no alias at all all work, and a wrong alias is refused.

A different sandbox per developer is not supported: an environment has one sandbox.

### 4.6 Change where feature PRs go

```powershell
pwsh -File scripts/Edit-SDLCEnvironment.ps1 -SetFeaturePrTarget develop
```

By hand: set `branches.featurePullRequestTarget` to the environment's name or branch. It must be a `pullRequest` environment.

To start feature branches from another branch, change `branches.createFeatureBranchesFrom`.

### 4.7 Choose where cherry-picks come from

On a `releaseBranch` environment:

```json
"promotion": { "method": "releaseBranch", "createReleaseBranchFrom": "main", "cherryPickCommitsFrom": "qa" }
```

- `git_preview_release` lists the commits that are in `cherryPickCommitsFrom` but not yet in `createReleaseBranchFrom`. You can filter them by Jira ID.
- You approve the exact list; only those commits are copied, in order, with a reference to the original (`git cherry-pick -x`).
- If any cherry-pick conflicts, everything is rolled back and the conflict is reported.

Helper: `-Update -Name main -CherryPickFrom qa -CreateReleaseBranchFrom main`.

### 4.8 Choose the Apex test level

| Level | What runs | Typical use |
|-------|-----------|-------------|
| `NoTestRun` | No tests | Developer sandboxes, quick checks |
| `RunSpecifiedTests` | Only the test classes you name | Fast feedback on the classes you changed |
| `RunLocalTests` | All tests in your code (not managed packages) | UAT, pre-production |
| `RunAllTestsInOrg` | Every test, including managed packages | Full regression |

- `salesforce.defaultApexTestLevel` applies to every environment; an environment's own `apexTestLevel` overrides it.
- [`Invoke-SFVerify.ps1`](../scripts/Invoke-SFVerify.ps1) uses that level for dry-runs and real deploys, and records it.
- The deploy check **rejects** a recorded deploy that ran a **weaker** level than the environment needs (`NoTestRun` < `RunSpecifiedTests` < `RunLocalTests` < `RunAllTestsInOrg`). A stronger level is fine.
- With `RunSpecifiedTests`, pass the classes: `-TestClasses "AccountServiceTest,CaseServiceTest"`. Without them the script runs `RunLocalTests`, because the Salesforce CLI needs a list for `RunSpecifiedTests`.

### 4.9 Turn "deploy before push" on or off

When an environment has a sandbox (`salesforceOrgUrl` or `salesforceOrgAlias`), `deployBeforePush` is `true` unless you set it to `false`. Before you commit, push or open a PR towards it, the change must have deployed successfully:

```powershell
pwsh -File scripts/Invoke-SFVerify.ps1 -TargetBranch main -Deploy -TestClasses "AccountServiceTest"
```

- **Org safety check first.** Before any dry-run or deploy, the script asks the Salesforce CLI which org the login really points to and **stops** (`SAFETY BLOCK`) when:
  - the org's address is in `salesforce.protectedOrgUrls`, or its alias is in `salesforce.protectedOrgAliases`;
  - the environment has a `salesforceOrgUrl` and the login points at a different org;
  - the org is a **production org**: anything that is not a sandbox, a scratch org or a Developer Edition org. This also blocks trial orgs. It cannot be turned off. Production is deployed by your release process, never by the kit;
  - the check itself fails (for example an expired login). The kit then refuses rather than guesses.
- **Shared-sandbox safety next** (with `deployScope: "changedOnly"`, the default). Many developers deploy to the same sandbox, so before every dry-run and deploy the script (`mcp-servers/shared/deploy-plan.js`):
  1. **Downloads the latest environment branch** (for example `bh_sf_dev`) and merges your branch into it **in memory** (nothing is changed in your folder). Uncommitted files are included.
  2. **Blocks on a merge conflict** (`MERGE CONFLICT`) and lists the files. Fix it first: see [SETUP-GUIDE, "Merge conflicts with an environment branch"](./SETUP-GUIDE.md#merge-conflicts-with-an-environment-branch).
  3. **Deploys only what your branch changes**, using the **merged** files. If a teammate already merged other lines of the same class into the environment branch, their lines are deployed too, so their work is never removed. Files only changed in the environment branch are not sent.
  4. **Blocks if you would overwrite someone's unmerged work** (`OVERWRITE BLOCK`). For each component you deploy that someone else changed last in the sandbox, the org's version is compared with the environment branch and with your merged files. If it matches neither, a teammate deployed work that is not merged yet. The block lists **what** (type and name), **who** and **when**, and **cannot be overridden**: ask them to merge their change first (or remove it from the sandbox).
  5. **Blocks deletes** (`DELETE BLOCK`). Removing components from a shared sandbox goes through your release process for now.
  6. If your branch changes no Salesforce files, nothing is sent and the deploy is recorded as done.
- The deploy record stores the org's address and a **fingerprint** of your source folders. With `salesforceOrgUrl` set, the commit check compares addresses, not aliases. Any later edit means you must deploy again.
- The record also stores a fingerprint of the **merged** files. If the environment branch later changes the same files, commit, push and PR are refused until you deploy again, because the sandbox no longer has your merged version.
- With `deployScope: "all"`, every `sourcePaths` folder is deployed **from your computer** and steps 3–5 are skipped (only the conflict check runs). Only use it for a sandbox nobody else deploys to.
- Always pass the story's test classes with `-TestClasses`. Without them, `RunSpecifiedTests` falls back to `RunLocalTests` and runs every test in the org.
- Push and PR also need the branch checked out with **no uncommitted changes** in `sourcePaths`, so exactly what was deployed is what gets pushed.
- **Push and PR are also refused on a merge conflict** with the environment branch the change is headed for, for every environment (with or without a sandbox).
- Only one deploy is remembered at a time. If feature PRs go to more than one `pullRequest` environment, deploy to `featurePullRequestTarget`, commit and push, then deploy to the next environment and open its PR.
- Set `"deployBeforePush": false` (helper: `-Update -Name main -DeployBeforePush false`) to only validate (dry-run) for that environment.
- The kit does not deploy after a PR is merged. Add PR validation and post-merge deploy jobs to your own CI.

All verify options:

| Option | Meaning |
|--------|---------|
| `-TargetBranch <environment>` | Which environment (name or branch). Default: `branches.featurePullRequestTarget`. |
| `-Deploy` | Real deploy to the environment's sandbox, and record it. `-TargetOrgAlias`, if given, must point at the environment's own org (any alias works when `salesforceOrgUrl` is set); `-SourceDir` is not allowed. |
| `-TestClasses "A,B"` | Test classes for `RunSpecifiedTests`. |
| `-TargetOrgAlias <alias>` | Dry-run against a different org (never a protected or production one). The conflict check still runs; the overwrite check is skipped, because that org is not the environment's sandbox. |
| `-SourceDir <path>` | Dry-run one folder instead of your changes (skips the shared-sandbox checks; not allowed with `-Deploy`). |
| `-SkipDeployDryRun` | Skip the dry-run. |
| `-SkipCodeAnalyzer` | Skip the Code Analyzer scan. |

### 4.10 Rename a branch or change branch names

| Want to… | Change |
|----------|--------|
| Rename an environment's branch | Create the new branch on the Git host, then `-Update -Name qa -Branch new-qa` (the helper also updates `featurePullRequestTarget`, `createFeatureBranchesFrom`, `cherryPickCommitsFrom` and `createReleaseBranchFrom` that used the old name). By hand, change all of those yourself. Then update CI and branch protection. |
| Change feature branch names | `branches.featureBranchName.pattern` |
| Use a different prefix per Jira issue type | `branches.featureBranchName.branchTypeByIssueType` |
| Make the summary part shorter or longer | `branches.featureBranchName.maxSlugLength` |
| Keep or drop capital letters | `branches.lowercaseBranchNames` |
| Change release branch names | that environment's `promotion.releaseBranchName` (keep a fixed start such as `release/`) |

If you change the naming standard for all projects, also change both presets and the `-ReleaseBranchTemplate` default in `Initialize-SDLC.ps1`.

---

## 5. Ready-made examples

**One branch, one sandbox** (feature → `main`, deploy to a sandbox first):

```json
"branches": { "createFeatureBranchesFrom": "main", "featurePullRequestTarget": "main" },
"environments": [
  { "name": "main", "branch": "main", "salesforceOrgAlias": "dev_sandbox", "apexTestLevel": "RunLocalTests" }
]
```

**`develop` for features, release into `main`:**

```json
"branches": { "createFeatureBranchesFrom": "develop", "featurePullRequestTarget": "develop" },
"environments": [
  { "name": "develop", "branch": "develop" },
  { "name": "main", "branch": "main", "salesforceOrgAlias": "demo_sf_dev",
    "promotion": { "method": "releaseBranch", "createReleaseBranchFrom": "main", "cherryPickCommitsFrom": "develop" } }
]
```

**QA → UAT → production with four sandboxes** (branches `bdev → bqa → buat → main`; sandboxes named by address so every developer can use their own aliases):

```json
"branches": {
  "createFeatureBranchesFrom": "main",
  "featurePullRequestTarget": "dev",
  "lowercaseBranchNames": false,
  "featureBranchName": {
    "pattern": "{branchType}/{jiraId}-{slug}",
    "branchTypeByIssueType": { "Story": "feature", "Bug": "bugfix", "Task": "chore", "default": "feature" },
    "maxSlugLength": 30
  }
},
"environments": [
  { "name": "dev",  "branch": "bdev", "salesforceOrgUrl": "https://acme--xdev.sandbox.my.salesforce.com", "apexTestLevel": "RunSpecifiedTests" },
  { "name": "qa",   "branch": "bqa",  "salesforceOrgUrl": "https://acme--xqa.sandbox.my.salesforce.com",  "apexTestLevel": "RunLocalTests" },
  { "name": "uat",  "branch": "buat", "salesforceOrgUrl": "https://acme--xuat.sandbox.my.salesforce.com", "apexTestLevel": "RunLocalTests",
    "promotion": { "method": "releaseBranch", "createReleaseBranchFrom": "buat", "cherryPickCommitsFrom": "bqa",
                   "releaseBranchName": "release/{source}-{target}-{dateIso}-{time}" } },
  { "name": "prod", "branch": "main",
    "promotion": { "method": "releaseBranch", "createReleaseBranchFrom": "main", "cherryPickCommitsFrom": "buat",
                   "releaseBranchName": "release/{source}-{target}-{dateIso}-{time}" } }
]
```

| Step | Branch | PR into | Deployed first to |
|------|--------|---------|-------------------|
| Story | `feature/CRM-1234-add-account-rating` | `bdev`, then (same branch) `bqa` | `xdev`, then `xqa` |
| QA → UAT (`/sdlc-release uat`) | `release/qa-uat-2026-12-29-1722` | `buat` | `xuat` |
| UAT → production (`/sdlc-release prod`) | `release/uat-prod-2026-12-29-1722` | `main` | none (production orgs are always refused; deploy it through your release process) |

Feature branches can never open a PR straight into `buat` or `main`; those environments only accept their own release branches.

**Developers deploy only up to QA; a release manager handles UAT and production.** Leave `salesforceOrgUrl` out of `uat` and `prod`, so the kit never deploys there, and list their addresses as protected, so no alias can reach them:

```json
"salesforce": {
  "protectedOrgAliases": ["prod", "production"],
  "protectedOrgUrls": ["https://acme--xuat.sandbox.my.salesforce.com", "https://acme.my.salesforce.com"]
},
"environments": [
  { "name": "dev", "branch": "bdev", "salesforceOrgUrl": "https://acme--xdev.sandbox.my.salesforce.com", "deployBeforePush": true },
  { "name": "qa",  "branch": "bqa",  "salesforceOrgUrl": "https://acme--xqa.sandbox.my.salesforce.com",  "deployBeforePush": true },
  { "name": "uat", "branch": "buat", "promotion": { "method": "releaseBranch", "cherryPickCommitsFrom": "bqa" } },
  { "name": "prod", "branch": "main", "promotion": { "method": "releaseBranch", "cherryPickCommitsFrom": "buat" } }
]
```

Keeping `uat` and `prod` in the list keeps their branches protected and lets the release manager use `/sdlc-release`. Whether developers can merge into them is decided by branch protection on the Git host, not by this file ([What the kit controls and what it doesn't](./SECURITY-AND-CREDENTIALS.md#what-the-kit-controls-and-what-it-doesnt)).

---

## 6. Upgrading an old settings file

Settings files written for older versions of the kit (with a `pipeline` section) **still work**: the kit translates the old names when it reads them, and the checker shows a warning. Do not mix old and new names in one file.

To convert a file to the new names (it keeps your values and puts the sections in the standard order):

```powershell
node mcp-servers/shared/config-cli.js upgrade sdlc.config.json            # preview
node mcp-servers/shared/config-cli.js upgrade --write sdlc.config.json    # save
python scripts/validate_config.py
```

| Old name | New name |
|----------|----------|
| `pipeline.baseBranch` | `branches.createFeatureBranchesFrom` |
| `pipeline.featureTarget` | `branches.featurePullRequestTarget` |
| `pipeline.lowercaseBranchNames` | `branches.lowercaseBranchNames` |
| `pipeline.featureBranchTemplate` | `branches.featureBranchName.pattern` |
| `pipeline.branchTypeMap` | `branches.featureBranchName.branchTypeByIssueType` |
| `pipeline.slugMaxLength` | `branches.featureBranchName.maxSlugLength` |
| `pipeline.stages` | `environments` |
| `stages[].orgAlias` | `environments[].salesforceOrgAlias` |
| `stages[].requireDeploy` | `environments[].deployBeforePush` |
| `stages[].testLevel` | `environments[].apexTestLevel` |
| `stages[].promoteVia` | `environments[].promotion` |
| `promoteVia.type` `pr` / `release` | `promotion.method` `pullRequest` / `releaseBranch` |
| `promoteVia.createFrom` | `promotion.createReleaseBranchFrom` |
| `promoteVia.cherryPickFrom` | `promotion.cherryPickCommitsFrom` |
| `promoteVia.branchTemplate` | `promotion.releaseBranchName` |
| `salesforce.testLevel` | `salesforce.defaultApexTestLevel` |

Very old files with neither `pipeline` nor `environments` fall back to the legacy `git.*` branch settings (`git.baseBranch`, `git.targetPrBranch`, `git.featureBranchTemplate`, `git.promotionBranchRules`, …) and `salesforce.targetOrgAlias`. Convert them to `branches` and `environments` by hand using this guide.
