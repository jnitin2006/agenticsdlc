# Salesforce Agentic SDLC — Complete Setup Guide (A to Z)

This is the **one guide** you need to install, configure, run and look after the Salesforce Agentic SDLC kit. It is written in plain English. Wherever a technical word is needed, it is explained in the [glossary](#glossary-words-used-in-this-guide).

| If you are… | Read these parts |
|-------------|------------------|
| **The person setting the kit up for a project** (tech lead, DevOps, architect) | Part A, Part B, Part D, Part E, Part I |
| **A developer joining the project** | Part A, Part C, Part F, Part H |
| **A security or platform reviewer** | Part A, Part D, Part G |

---

## Contents

- [Glossary (words used in this guide)](#glossary-words-used-in-this-guide)
- **Part A — Understand the kit**
  - [A1. What the kit does](#a1-what-the-kit-does)
  - [A2. How the delivery pipeline works](#a2-how-the-delivery-pipeline-works)
  - [A3. What is shared and what is personal](#a3-what-is-shared-and-what-is-personal)
- **Part B — One-time project setup (tech lead)**
  - [B1. Install the prerequisites](#b1-install-the-prerequisites)
  - [B2. Add the kit to your Salesforce repository](#b2-add-the-kit-to-your-salesforce-repository)
  - [B3. Create the project settings file](#b3-create-the-project-settings-file)
  - [B4. Create the pipeline branches and protect them](#b4-create-the-pipeline-branches-and-protect-them)
  - [B5. Set up CI and code owners](#b5-set-up-ci-and-code-owners)
  - [B6. Commit the kit](#b6-commit-the-kit)
- **Part C — Per-developer setup (everyone)**
  - [C0. Company single sign-on (SSO): step by step](#c0-company-single-sign-on-sso-step-by-step)
  - [C1. Sign in to Git](#c1-sign-in-to-git)
  - [C2. Create your personal Jira and Git tokens](#c2-create-your-personal-jira-and-git-tokens)
  - [C3. Give your tokens to VS Code](#c3-give-your-tokens-to-vs-code)
  - [C4. Company-hosted Jira or Git: allow your hosts](#c4-company-hosted-jira-or-git-allow-your-hosts)
  - [C5. Corporate proxy and company certificates](#c5-corporate-proxy-and-company-certificates)
  - [C6. Sign in to your Salesforce orgs](#c6-sign-in-to-your-salesforce-orgs)
  - [C7. Run the health check](#c7-run-the-health-check)
- **Part D — Configuration reference (every setting)**
  - [D1. Where every setting is explained](#d1-where-every-setting-is-explained)
  - [D8. Environment variables](#d8-environment-variables)
- [**Part E — Add, remove and change environments**](#part-e--add-remove-and-change-environments)
- **Part F — Daily use**
  - [F1. Run a Jira story](#f1-run-a-jira-story)
  - [F2. Release to a later environment](#f2-release-to-a-later-environment)
  - [F3. Where the kit saves things](#f3-where-the-kit-saves-things)
  - [F4. Shared sandboxes and merge conflicts](#f4-shared-sandboxes-and-merge-conflicts)
- **Part G — Security and governance**
  - [G1. Built-in guardrails](#g1-built-in-guardrails)
  - [G2. What is enforced by code and what is guidance](#g2-what-is-enforced-by-code-and-what-is-guidance)
  - [G3. If a secret leaks](#g3-if-a-secret-leaks)
- [**Part H — Troubleshooting**](#part-h--troubleshooting)
- [**Part I — Go-live checklist**](#part-i--go-live-checklist)

---

## Glossary (words used in this guide)

| Word | Plain meaning |
|------|---------------|
| **Repository (repo)** | The project folder that Git tracks, shared by the team through a Git host such as GitHub. |
| **Branch** | A separate line of work inside the repo. `main` and `qa` are branches. |
| **Feature branch** | Your own branch for one Jira story, for example `feature/CRM-123-add-account-rating`. |
| **Pull Request (PR)** | A request to copy the changes from one branch into another. A person reviews and merges it. |
| **Cherry-pick** | Copying one chosen commit from one branch to another, without copying everything else. |
| **Release branch** | A short-lived branch that collects only the commits you approved for the next environment. |
| **Org** | A Salesforce environment (production, sandbox or scratch org). |
| **Alias** | A short nickname for an org on your computer, for example `demo_sf_dev`. You create it when you log in with the Salesforce CLI. |
| **Environment** | One step of your delivery pipeline (for example `qa`, `uat`, `main`). Each environment has a Git branch and, optionally, a Salesforce sandbox. Older versions of the kit called this a *stage*. |
| **Token / PAT** | A personal password-like key that lets tools call Jira or Git on your behalf. Never share it. |
| **MCP server** | A small helper program that lets Copilot talk to Jira and Git. This kit has two: `jira-mcp` and `git-mcp`. |
| **Gate** | A checkpoint where the agent stops and waits for you to say "yes". |
| **Agent** | A Copilot assistant with a specific role, for example `sf-sdlc-orchestrator`. |
| **Skill** | A set of written instructions the agent loads for a topic, for example Apex security. |

---

# Part A — Understand the kit

## A1. What the kit does

The kit turns GitHub Copilot in VS Code into a careful Salesforce team member. You give it a Jira story number. It then:

1. Reads the story and asks you about anything unclear.
2. Creates a feature branch for the story.
3. Looks for existing Salesforce code and settings it can reuse, then proposes a plan.
4. After you approve the plan, writes the code and tests.
5. Checks the work (tests, security, deployment checks) and shows you a summary.
6. After you approve, and after you confirm the commit, opens a Pull Request with a plain-English title and description that anyone can understand.

It **stops and waits for you** at four points (the gates): open questions, branch pull, plan and changes. It never merges a Pull Request.

The kit has three layers:

| Layer | What it is | Where it lives |
|-------|------------|----------------|
| **Rules** | The constitution, global instructions, file-type rules | [`AGENTS.md`](../AGENTS.md), [`.github/copilot-instructions.md`](../.github/copilot-instructions.md), [`.github/instructions/`](../.github/instructions/) |
| **Brains** | 6 agents, 11 slash commands, 59 Salesforce skills, 5 output templates | [`.github/agents/`](../.github/agents/), [`.github/prompts/`](../.github/prompts/), [`.github/skills/`](../.github/skills/), [`templates/`](../templates/) |
| **Hands** | Two MCP servers (Jira with 10 tools, Git with 15 tools) and 6 scripts | [`mcp-servers/`](../mcp-servers/), [`scripts/`](../scripts/) |

Everything is driven by one settings file: [`sdlc.config.json`](../sdlc.config.json).

There is **no Docker** and **no `npm install`**. The MCP servers use only what comes with Node.js.

## A2. How the delivery pipeline works

A **pipeline** is the path a change takes from your computer to the final environment. You describe it in `sdlc.config.json`: the `branches` section says where feature branches start and where their PRs go, and `environments` is the ordered list of environments.

The kit ships with two environments:

```mermaid
flowchart LR
    M[(main)] -- "1. cut feature branch" --> F[feature/CRM-123-add-account-rating]
    F -- "2. PR" --> Q[(qa<br/>no Salesforce org)]
    M -- "3. cut release branch" --> R[release/qa-main-2025-06-01-0905]
    Q -. "4. cherry-pick approved commits" .-> R
    R -- "5. deploy to demo_sf_dev, then PR" --> M2[(main<br/>org: demo_sf_dev)]
```

In words:

1. Every feature branch starts from `main` (`branches.createFeatureBranchesFrom`).
2. Feature branches open Pull Requests into `qa` (`branches.featurePullRequestTarget`). `qa` has no Salesforce sandbox, so nothing is deployed.
3. When you want to release, `/sdlc-release` creates a release branch from `main`.
4. It copies only the commits you approve from `qa` into that release branch (cherry-pick).
5. Because `main` has an org (`demo_sf_dev`), the change must deploy successfully there before it can be committed or pushed. Then a Pull Request into `main` is opened. You review and merge it.

You can add environments (for example UAT), remove them, give one a sandbox, or change where cherry-picks come from. See [Part E](#part-e--add-remove-and-change-environments).

## A3. What is shared and what is personal

| Shared with the team (committed to Git) | Personal to each developer (never committed) |
|-----------------------------------------|----------------------------------------------|
| `sdlc.config.json` (all non-secret settings) | Jira token, Git token, Jira email |
| Agents, skills, prompts, instructions, templates | Salesforce CLI logins (stored by the `sf` CLI) |
| MCP servers and scripts | `.env` file (optional, git-ignored) |
| `.vscode/mcp.json` (asks each person for their tokens) | `.sdlc/` folder (state, reports, audit log) |

Everyone uses **their own** identity for Jira, Git and Salesforce. There are no shared team tokens.

---

# Part B — One-time project setup (tech lead)

Do this **once per project**. Developers then follow Part C.

## B1. Install the prerequisites

Every developer needs these on their computer. Each one must be on the `PATH` (you can type its name in a terminal and it runs).

| Software | Version | Needed? | Why | Windows install command |
|----------|---------|---------|-----|-------------------------|
| VS Code | Latest | Yes | The editor | `winget install Microsoft.VisualStudioCode` |
| GitHub Copilot + Copilot Chat extensions | Latest | Yes | The AI agent | Install from the VS Code Extensions view |
| Node.js | 22 or newer (24+ if you need a proxy, see [C5](#c5-corporate-proxy-and-company-certificates)) | Yes | Runs the two MCP servers and the tests | `winget install OpenJS.NodeJS.LTS` |
| Git | 2.38 or newer | Yes | Version control. 2.38+ is needed for the merge-conflict checks before deploy, push and PR | `winget install Git.Git` |
| Salesforce CLI (`sf`) | v2 | Yes | Log in to orgs, deploy, run tests | `npm install --global @salesforce/cli` |
| PowerShell 7 (`pwsh`) | 7.0 or newer | Yes | Runs the scripts in `scripts/` | `winget install Microsoft.PowerShell` |
| Python | 3.11 or newer | Yes | Runs the settings and secret checker (`validate_config.py`), which CI also runs | `winget install Python.Python.3.12` |
| Salesforce Code Analyzer plugin | Latest | Recommended | Static code scanning | `sf plugins install @salesforce/plugin-code-analyzer` |

> **Note:** Windows PowerShell 5.1 (`powershell`) is **not** enough. The scripts need PowerShell 7 (`pwsh`). In the VS Code terminal, choose the **PowerShell** profile that runs `pwsh`, or start commands with `pwsh -File`.

When you open the project, VS Code offers the recommended extensions listed in [`.vscode/extensions.json`](../.vscode/extensions.json). Accept them.

## B2. Add the kit to your Salesforce repository

Copy the kit into the root of your existing Salesforce DX repository. It must contain `sfdx-project.json`; without it the verify and deploy script cannot run. (You can open the kit folder on its own to read or try it, but Salesforce checks will not work there.)

To add the kit to an existing repository, copy these items into the repository root:

| Copy | What it is |
|------|------------|
| `.github/agents/`, `.github/instructions/`, `.github/prompts/`, `.github/skills/`, `.github/copilot-instructions.md` | Agents, rules, slash commands, skills |
| `.github/CODEOWNERS`, `.github/workflows/ci.yml`, `.github/pull_request_template.md` | Review ownership, CI and the PR description template (keep it identical to `templates/pull-request.md`; a test checks this). **Merge** with yours if you already have them. |
| `.vscode/mcp.json`, `.vscode/mcp.env-mode.example.json`, `.vscode/settings.json`, `.vscode/extensions.json` | VS Code wiring. **Merge** `settings.json` and `extensions.json` if you already have them, and keep them strict JSON (no comments, no trailing commas), because `validate_config.py` and CI read every `.vscode/*.json` file. |
| `AGENTS.md` | The project constitution |
| `mcp-servers/`, `scripts/`, `templates/`, `tests/`, `config/presets/`, `docs/` | Servers, scripts, templates, tests, presets, documentation |
| `sdlc.config.json`, `sdlc.config.schema.json`, `.env.example`, `README.md` | Settings, settings rules, credentials template, overview |
| `.gitattributes` | Keeps line endings consistent (LF) |

Then copy the rules from the kit's [`.gitignore`](../.gitignore) into your own `.gitignore`. These rules stop secrets (`.env`, keys, Salesforce auth files) and the local `.sdlc/` folder from being committed.

> **Warning about `.gitattributes`:** if your repository already uses Windows (CRLF) line endings, adding `* text=auto eol=lf` makes Git want to rewrite those files once. Run `git add --renormalize .` in a separate, reviewed commit, or leave out `.gitattributes`.

The kit never touches your Salesforce metadata (`force-app/`), `sfdx-project.json` or `manifest/`.

## B3. Create the project settings file

You have two options.

### Option 1 — Use the setup wizard (easiest)

In the VS Code terminal:

```powershell
pwsh -File scripts/Initialize-SDLC.ps1
```

It asks four questions:

1. **Brownfield or greenfield?** Choose *brownfield* if your Salesforce org already exists with code. Choose *greenfield* for a brand-new build.
2. **Project name.**
3. **Base branch.** The branch feature branches start from (usually `main`).
4. **Feature PR target.** The branch feature Pull Requests go into (for example `qa`).

It then writes `branches` and `environments`. Feature branches start from the base branch and open PRs into the target branch. If the two are different, it adds a release environment for the base branch, filled by cherry-picks from the target branch.

You can also pass everything on the command line (useful for automation):

```powershell
pwsh -File scripts/Initialize-SDLC.ps1 `
  -Mode brownfield `
  -ProjectName "Acme CRM" `
  -ApiVersion "67.0" `
  -BaseBranch main `
  -TargetPrBranch qa `
  -TargetOrgAlias "" `
  -ReleaseOrgAlias demo_sf_dev `
  -ReleaseTestLevel RunSpecifiedTests `
  -JiraDeploymentType cloud `
  -JiraBaseUrl "https://acme.atlassian.net" `
  -JiraProjectKey CRM
```

| Parameter | Meaning | Default |
|-----------|---------|---------|
| `-Mode` | `brownfield` or `greenfield`; picks the matching preset in [`config/presets/`](../config/presets/) | asked |
| `-ProjectName` | Project name | asked |
| `-ApiVersion` | Salesforce API version | `67.0` |
| `-BaseBranch` | Branch feature branches start from | asked (`main`) |
| `-TargetPrBranch` | Branch feature PRs go into (the first environment) | asked (`qa`) |
| `-TargetOrgAlias` | Sandbox of that first environment (leave empty for "no sandbox") | empty |
| `-TargetTestLevel` | Apex test level for that sandbox (needs `-TargetOrgAlias`) | `salesforce.defaultApexTestLevel` |
| `-ReleaseOrgAlias` | Sandbox of the release environment (the base branch) | empty |
| `-ReleaseTestLevel` | Apex test level for the release sandbox (needs `-ReleaseOrgAlias`) | `salesforce.defaultApexTestLevel` |
| `-FeatureBranchTemplate` | Feature branch naming pattern | preset value (`{branchType}/{jiraId}-{slug}`) |
| `-ReleaseBranchTemplate` | Release branch naming pattern | `release/{source}-{target}-{dateIso}-{time}` |
| `-GitProvider` | `auto`, `github`, `gitlab`, `bitbucket`, `bitbucket-server`, `azure-devops`, `generic` | `auto` |
| `-JiraDeploymentType` | `cloud`, `server` or `datacenter` | `cloud` |
| `-JiraAuthType` | `auto`, `basic` or `bearer` | `auto` |
| `-JiraBaseUrl` | Your Jira address | empty |
| `-JiraProjectKey` | Your Jira project key, for example `CRM` | empty |
| `-CreateEnvFile` | Also creates a personal `.env` from `.env.example` | off |
| `-Force` | Overwrites `sdlc.config.json` **without** making a backup | off (a backup `sdlc.config.json.bak` is made) |

The wizard also creates the local `.sdlc/` folders.

The two presets differ only in mode, default test level and coverage target:

| Setting | Brownfield preset | Greenfield preset |
|---------|-------------------|-------------------|
| `project.mode` | `brownfield` (reuse first, smallest safe change) | `greenfield` (clean new architecture) |
| `salesforce.defaultApexTestLevel` | `RunSpecifiedTests` | `RunLocalTests` |
| `salesforce.minimumCodeCoverage` | `85` | `90` |

Both presets use the same branch naming: `{branchType}/{jiraId}-{slug}` for feature branches and `release/{source}-{target}-{dateIso}-{time}` for release branches. The presets are only starting templates; the agent reads only `sdlc.config.json`. See [which file do I change?](./CONFIG-GUIDE.md#2-which-file-do-i-change).

### Option 2 — Edit the file by hand

Open [`sdlc.config.json`](../sdlc.config.json) in VS Code. The editor checks every field against [`sdlc.config.schema.json`](../sdlc.config.schema.json): hover over a field to see help, and mistakes are underlined. The [Settings Guide](./CONFIG-GUIDE.md) explains every field.

After any change, check the file:

```powershell
python scripts/validate_config.py
```

The minimum things to fill in for a new project:

- `project.name` and `project.mode`
- `branches` and `environments`: your branches and the sandbox address (`salesforceOrgUrl`) of each environment that has one
- `jira.baseUrl` and `jira.projectKey`
- `jira.acceptanceCriteriaFields`, if your team stores Acceptance Criteria in a custom field

## B4. Create the pipeline branches and protect them

Every environment branch in `environments` must exist on the Git host **before** the first Pull Request targets it. For the default settings, create `qa` from `main` once:

```powershell
git fetch origin
git push origin origin/main:refs/heads/qa
```

Then, on your Git host, turn on branch protection for **every environment branch** (for example `qa` and `main`):

- Require a Pull Request before merging (no direct pushes).
- Require at least one approval.
- Require review from code owners.
- Require the CI check to pass.
- Block force-pushes and deletion.

The kit already refuses to commit or push directly to environment branches. Branch protection on the Git host is the real final control, so always turn it on.

Also add a rule for `release/*` (or your `releaseBranchName` folder) that blocks force-pushes, so an approved release branch can't be rewritten. The kit only protects the exact branch name `release`, not each release branch.

## B5. Set up CI and code owners

- **CI:** [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) checks the kit itself: the MCP server code, the unit tests, and the settings and secrets. It does **not** validate or deploy your Salesforce metadata. For a real pipeline, add your own jobs: a PR check (for example `sf project deploy validate` with tests, signed in with a CI-only JWT login) and a deploy after merge. CI runs on every Pull Request and on pushes to the branches listed under `on.push.branches`. **Keep that list equal to your environment branches** (the default is `main` and `qa`). If you use another CI system, run the same three commands there:

  ```bash
  for f in mcp-servers/*/*.js; do node --check "$f"; done
  node --test tests/*.test.js
  python3 scripts/validate_config.py
  ```

- **Code owners:** [`.github/CODEOWNERS`](../.github/CODEOWNERS) makes the settings file, MCP servers, scripts, agents, prompts, skills, instructions, templates and workflows need review from a trusted owner. Replace the owner in it (`@jnitin2006`) with your platform or security team, then turn on "Require review from Code Owners" in branch protection.

## B6. Commit the kit

Commit the kit on a feature branch and open a Pull Request, like any other change. Commit everything **except** `.env` and `.sdlc/`. The `.gitignore` rules already protect those.

---

# Part C — Per-developer setup (everyone)

Each developer does this **once on their own computer**.

> **Does your company use single sign-on (SSO) for Jira and Git?** Follow [C0](#c0-company-single-sign-on-sso-step-by-step) from top to bottom. It walks you through C1–C7 in the right order for SSO. If not, start at [C1](#c1-sign-in-to-git).

## C0. Company single sign-on (SSO): step by step

**SSO** means you sign in once through a company page (for example Okta, Microsoft Entra ID, Ping or ADFS) instead of a separate password for each tool.

The agent cannot use that sign-in page. It talks to Jira and Git through two helper programs, the **MCP servers**, and they need two things from you:

1. The **address** of your Jira and Git.
2. A **personal token**: a long, random key that you create once while signed in through SSO. The token works for you without the sign-in page.

> **Never** type your SSO password into VS Code, a `.env` file or the chat. The kit never needs it.

### Step 1. Collect these answers from your tech lead or IT team

| Question | Example answer |
|----------|----------------|
| What is our Jira address? Is it Jira Cloud (ends in `.atlassian.net`) or Jira Data Center (our own server)? | `https://yourcompany.atlassian.net` (Cloud) or `https://jira.company.com` (Data Center) |
| What is our Git host? | GitHub Enterprise Cloud, GitHub Enterprise Server, Azure DevOps, GitLab or Bitbucket Data Center |
| Are personal tokens allowed for Jira and for Git? How long may they last? | "Yes, up to 90 days" |
| Do we use a web proxy, or a company certificate that inspects web traffic? | If yes, you also need [C5](#c5-corporate-proxy-and-company-certificates) |

### Step 2. Tech lead only: put the team addresses in `sdlc.config.json`

The tech lead does this once, for the whole team. Developers can skip this step.

```json
"jira": {
  "deploymentType": "datacenter",
  "baseUrl": "https://jira.company.com",
  "authType": "bearer"
},
"git": {
  "provider": "github",
  "apiUrl": ""
}
```

- **Jira Cloud:** `"deploymentType": "cloud"`, `"authType": "auto"` (signs in with your email and token).
- **Jira Data Center:** `"deploymentType": "datacenter"`, `"authType": "bearer"` (signs in with the token only).
- **`git.apiUrl`:** leave it empty unless the kit cannot work out the Git API address from your Git remote. That can happen with GitHub Enterprise Server, self-hosted GitLab, Bitbucket Data Center or Azure DevOps Server. Examples are in the [provider snippets](#provider-snippets).
- Every setting is explained in the [Config Guide](./CONFIG-GUIDE.md).

### Step 3. Sign in to Git through SSO

Git for Windows includes **Git Credential Manager (GCM)**. GCM opens your company sign-in page and then remembers the login safely in Windows.

```powershell
git credential-manager --version          # shows a version number if GCM is installed
git config --global credential.helper manager
git fetch                                 # a browser window opens: sign in as usual
```

- After you sign in, `git fetch`, pull and push work without asking again.
- **Azure DevOps** signs you in with Microsoft Entra ID. **GitHub** opens a GitHub page, and then your company sign-in page.
- **The terminal asks for a username and password instead of opening a browser:** type your username, then paste your personal Git token from Step 5 as the password. Never type your SSO password.
- **An old or wrong login is remembered:** open **Windows Credential Manager → Windows Credentials** and remove the entries that start with `git:https://<your Git host>`. Then run `git fetch` again.
- SSH keys also work if your team uses them.

### Step 4. Create your personal Jira token

**Jira Cloud**
1. Open <https://id.atlassian.com/manage-profile/security/api-tokens>. Your company sign-in page appears. Sign in.
2. Click **Create API token**. Name it `Agentic SDLC` and choose an expiry date.
3. Copy the token now. You cannot see it again.
4. You will also need the email address you use for Jira.

**Jira Data Center (company server)**
1. Open your Jira address in the browser and sign in through SSO.
2. Click your profile picture → **Profile** → **Personal Access Tokens** → **Create token**.
3. Name it `Agentic SDLC`, choose an expiry date and copy the token.
4. You do not need an email address.

If the button or menu is missing, your Jira admin has turned tokens off. Ask them to allow them. Do not work around company policy.

### Step 5. Create your personal Git token (only needed to open Pull Requests)

Without a Git token, you can still pull, branch, commit and push, because GCM handles those (Step 3). The agent then gives you a link and the PR text to paste instead of opening the PR for you.

| Git host | How to create the token with SSO |
|----------|----------------------------------|
| **GitHub (with SAML SSO)**, **fine-grained token** (recommended) | Sign in through SSO first. Go to **Settings → Developer settings → Personal access tokens → Fine-grained tokens**. Set **Resource owner** to your organization and limit access to this repository. Give **Contents: Read and write** and **Pull requests: Read and write**. Your organization may need to approve the token. Until then it shows as *pending*. |
| **GitHub (with SAML SSO)**, **classic token** | Create the token with the `repo` scope. Then, in the token list, click **Configure SSO → Authorize** next to your organization. Without this, GitHub answers `403 SAML enforcement`. |
| **Azure DevOps (Microsoft Entra ID)** | **User settings → Personal access tokens → New token**. Choose your organization and give **Code: Read & write**. |
| **GitLab (with SSO)** | Sign in through SSO, then **User settings → Access tokens**. Give the `api` scope. |
| **Bitbucket Data Center** | **Manage account → HTTP access tokens**. Give **Repository write**. |

### Step 6. Allow your company hosts (only for company-hosted Jira or Git)

Skip this step if your Jira address ends in `.atlassian.net` **and** your Git host is `github.com`, `gitlab.com`, `bitbucket.org` or `dev.azure.com`.

Otherwise, create a file named `.env` in the project root. `.env` is git-ignored, so it is never committed. It needs only this one line, with your own hosts:

```env
SDLC_ALLOWED_HOSTS=jira.company.com,github.company.com
```

For safety, the kit sends tokens only to hosts on this list ([C4](#c4-company-hosted-jira-or-git-allow-your-hosts)).

### Step 7. Give the address and tokens to VS Code

1. Open **Copilot Chat** and switch to **Agent** mode.
2. When the `jira` and `git` servers start, VS Code asks four questions:

   | Question | What to enter |
   |----------|---------------|
   | **Jira Base URL** | Leave it empty to use the team address from Step 2, or type your Jira address |
   | **Jira Email** | **Cloud:** your Jira email. **Data Center:** leave it empty. |
   | **Jira API Token** | The token from Step 4 |
   | **Git Token** | The token from Step 5, or leave it empty |

3. VS Code saves the answers in Windows Credential Manager, never in a project file. This is [Option A in C3](#option-a--vs-code-asks-you-recommended); Options B and C also work with SSO.

### Step 8. Proxy and company certificates (only if Step 1 said yes)

Follow [C5](#c5-corporate-proxy-and-company-certificates). Typical signs that you need it: `unable to get local issuer certificate` or `self-signed certificate in certificate chain`.

### Step 9. Sign in to Salesforce

Follow [C6](#c6-sign-in-to-your-salesforce-orgs). If Salesforce also uses SSO, use the sandbox's own address (the `salesforceOrgUrl` of its environment) so the browser shows the SSO page. The alias is your own choice, for example:

```powershell
sf org login web --alias my_dev --instance-url https://yourcompany--dev.sandbox.my.salesforce.com
```

### Step 10. Check that everything works

```powershell
pwsh -File scripts/Test-SDLCSetup.ps1
```

This checks that the servers start. To check that your **sign-in** works, ask in Copilot Chat (Agent mode):

| Ask | Good result |
|-----|-------------|
| "Run jira_whoami" | Shows your name and email from Jira |
| "Run git_whoami" | Shows your Git host (`provider`) and `hasApiToken: true` (or `false` if you skipped Step 5) |
| "List open pull requests" | Shows a list, which may be empty, and no error |

### When a token expires or you get a new one

Signing out of SSO in the browser does **not** stop a token. A token stops working when it expires, when it is revoked, or when IT changes the rules.

1. Create a new token (Step 4 or Step 5). On GitHub, authorize a classic token for SSO again.
2. In VS Code, press **Ctrl+Shift+P** → **MCP: List Servers** → choose the server. Clear the stored input or restart the server, then enter the new token.

### SSO problems and fixes

| You see | What it means | Fix |
|---------|---------------|-----|
| `SSO login page returned instead of JSON` | The request reached your company sign-in page. The token is missing, wrong or expired, or a password was used. | Create a new token (Step 4 or 5) and enter it again (Step 7) |
| Jira `401` on Data Center | The token is being sent as email + password | Set `"authType": "bearer"` (Step 2) and leave **Jira Email** empty |
| `403 SAML enforcement` or `Authorize SSO using: <link>` | The GitHub token is not authorized for your organization | Open the link, or click **Configure SSO → Authorize** (Step 5) |
| `Refusing to send request to "<host>"` | The host is not on the allow-list | Step 6, then restart the servers |
| `git fetch` keeps asking for a password | GCM is not being used, or an old login is stored | Step 3 |
| Certificate errors | A proxy is inspecting web traffic | Step 8 |

More fixes are in [Part H](#part-h--troubleshooting).

## C1. Sign in to Git

Open the project in VS Code, open a terminal and run:

```powershell
git fetch
```

If your company uses single sign-on (SSO), Git Credential Manager (installed with Git for Windows) opens a browser window. Sign in as normal. Windows remembers the login safely. You can also use SSH keys if your team prefers.

> **Never** put a token inside a remote URL (for example `https://token@github.com/...`).

## C2. Create your personal Jira and Git tokens

> **Never** type your company SSO password (Okta, Microsoft Entra, Ping, ADFS) into VS Code or a `.env` file. Use the personal tokens below.

### Jira token

| Your Jira | What to create | Settings in `sdlc.config.json` |
|-----------|----------------|--------------------------------|
| **Jira Cloud** (address ends in `.atlassian.net`) | Sign in through the browser, then create an API token at <https://id.atlassian.com/manage-profile/security/api-tokens>. You also need your Jira email. | `"deploymentType": "cloud"`, `"authType": "auto"` (uses email + token) |
| **Jira Server / Data Center** (company address) | In Jira: profile picture → **Profile** → **Personal Access Tokens** → **Create token**. No email needed. | `"deploymentType": "datacenter"` (or `"server"`), `"authType": "bearer"` |
| **OAuth bearer token** from your company | Use the token your IT team provides; refresh it when it expires | `"authType": "bearer"` |
| **IT blocks all Jira tokens** | Ask IT to approve an OAuth 2.0 app or scoped tokens. Do not work around company policy. | — |

### Git token (only needed so the agent can open Pull Requests)

| Git host | Where to create it | Permissions |
|----------|-------------------|-------------|
| **GitHub / GitHub Enterprise** | Settings → Developer settings → Personal access tokens. Prefer a **fine-grained** token limited to this repository. | Contents: read/write, Pull requests: read/write |
| GitHub with **SAML SSO** | After creating the token, click **Configure SSO → Authorize** next to your organization. Without this, GitHub answers `403 SAML enforcement`. | — |
| **GitLab** (cloud or self-hosted) | User Settings → Access Tokens | `api` |
| **Bitbucket Cloud** | Atlassian account → Security → **API tokens** (create a token with Bitbucket scopes; app passwords are being retired). Set `GIT_USERNAME` to the username the token needs (usually your Atlassian email). | Pull requests: write |
| **Bitbucket Server / Data Center** | Manage account → HTTP access tokens | Repository write |
| **Azure DevOps** | User settings → Personal access tokens | Code: read & write |
| **No token allowed** | Leave the Git token empty. Pull, branch, commit and push still work through your Git login. When asked to open a Pull Request, the agent gives you the title and description to paste, plus a link to the new-PR page (GitHub and GitLab fill in the text for you; Bitbucket Cloud and Azure DevOps fill in only the branches; Bitbucket Server has no link). | — |

## C3. Give your tokens to VS Code

Pick **one** option.

### Option A — VS Code asks you (recommended)

This is already set up in [`.vscode/mcp.json`](../.vscode/mcp.json).

1. Open **Copilot Chat** and switch to **Agent** mode.
2. The first time the `jira` and `git` servers start, VS Code asks for:
   - **Jira Base URL** (for example `https://yourcompany.atlassian.net`)
   - **Jira Email** (leave empty for Jira Server/Data Center bearer tokens)
   - **Jira API Token** (hidden as you type)
   - **Git Token** (hidden as you type)
3. VS Code stores the answers in your computer's secure credential store (Windows Credential Manager, macOS Keychain or Linux Secret Service). They never go into a project file.

To change a stored value later: **Ctrl+Shift+P** → **MCP: List Servers** → choose the server → restart it, or clear the stored input.

### Option B — A private `.env` file

1. Copy [`.env.example`](../.env.example) to a new file named `.env` in the project root. `.env` is git-ignored.
2. Fill in your values. Copy the snippet for your Jira and Git hosts from [Provider snippets](#provider-snippets) below.
3. Copy [`.vscode/mcp.env-mode.example.json`](../.vscode/mcp.env-mode.example.json) over `.vscode/mcp.json`. This stops VS Code from asking for tokens. Do not commit that change to `.vscode/mcp.json`. It is a personal choice.

### Option C — Windows user environment variables

Set `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` and `GIT_TOKEN` (plus any optional ones from [D8](#d8-environment-variables)) as user environment variables. Use `.vscode/mcp.env-mode.example.json` as in Option B. Restart VS Code afterwards.

If your company uses SSO, the table in [C0](#c0-company-single-sign-on-sso-step-by-step) shows where each address and token goes.

### Which value wins?

1. Values VS Code passes in (Option A) or OS environment variables (Option C)
2. Values in `.env` (only used when the same variable is not already set)
3. Values in `sdlc.config.json`

The servers read `sdlc.config.json` and `.env` **once, when they start**. After changing either one, restart the servers (**MCP: List Servers** → restart) or restart VS Code.

### Provider snippets

Copy the block that matches your hosts into `.env`. With Option A you only need the non-secret lines (for example `SDLC_ALLOWED_HOSTS`).

**Jira Cloud**
```env
JIRA_DEPLOYMENT_TYPE=cloud
JIRA_BASE_URL=https://your-org.atlassian.net
JIRA_AUTH_TYPE=basic
JIRA_EMAIL=you@company.com
JIRA_API_TOKEN=<your Atlassian API token>
```

**Jira Server / Data Center**
```env
JIRA_DEPLOYMENT_TYPE=datacenter
JIRA_BASE_URL=https://jira.company.internal
JIRA_AUTH_TYPE=bearer
JIRA_API_TOKEN=<your personal access token>
SDLC_ALLOWED_HOSTS=jira.company.internal
```

**GitHub / GitHub Enterprise Server**
```env
GIT_PROVIDER=github
GIT_TOKEN=<your token>
# GitHub Enterprise Server only (usually worked out from the remote URL):
# GIT_API_URL=https://github.company.internal/api/v3
# SDLC_ALLOWED_HOSTS=github.company.internal
```

**GitLab / self-hosted GitLab**
```env
GIT_PROVIDER=gitlab
GIT_TOKEN=<your token with api scope>
# Self-hosted only:
# GIT_API_URL=https://gitlab.company.internal/api/v4
# SDLC_ALLOWED_HOSTS=gitlab.company.internal
```

**Bitbucket Cloud**
```env
GIT_PROVIDER=bitbucket
GIT_USERNAME=<the username your API token needs, usually your Atlassian email>
GIT_TOKEN=<your Bitbucket API token>
```

**Bitbucket Server / Data Center**
```env
GIT_PROVIDER=bitbucket-server
GIT_TOKEN=<your HTTP access token>
# GIT_API_URL=https://bitbucket.company.internal/rest/api/1.0
SDLC_ALLOWED_HOSTS=bitbucket.company.internal
```

**Azure DevOps**
```env
GIT_PROVIDER=azure-devops
GIT_TOKEN=<your PAT with Code read & write>
# Only if the remote URL uses a custom alias:
# AZURE_DEVOPS_ORG=your-org
# AZURE_DEVOPS_PROJECT=your-project
# Azure DevOps Server (on-premises) only:
# SDLC_ALLOWED_HOSTS=tfs.company.internal
```

**Any other Git host (no Pull Request API)**
```env
GIT_PROVIDER=generic
```

## C4. Company-hosted Jira or Git: allow your hosts

For safety, the MCP servers only send your tokens to a fixed list of well-known hosts:

`api.github.com`, `github.com`, `gitlab.com`, `api.bitbucket.org`, `bitbucket.org`, `dev.azure.com`, `*.visualstudio.com`, `*.atlassian.net`

If your Jira or Git is company-hosted (Jira Server/Data Center, GitHub Enterprise Server, self-hosted GitLab, Bitbucket Server, Azure DevOps Server, or any custom `GIT_API_URL`), add your hosts to your **personal** `.env` file:

```env
SDLC_ALLOWED_HOSTS=jira.company.com,github.company.com,*.corp.example
```

- Separate hosts with commas. `*.` wildcards are allowed.
- This works with every credential option, including Option A, because the servers always read `<project root>/.env`.
- It is deliberately **not** a setting in `sdlc.config.json`. That file is shared, so a malicious Pull Request could otherwise send everyone's tokens to another server.
- Without it you will see: `Refusing to send request to "<host>": host is not on the allow-list`.

## C5. Corporate proxy and company certificates

These settings are read by Node.js **when it starts**, so they must be **Windows user environment variables**, not lines in `.env`. Restart VS Code after setting them.

| Need | Set these user environment variables |
|------|--------------------------------------|
| Your company inspects HTTPS traffic or uses its own root certificate | `NODE_EXTRA_CA_CERTS=C:\path\to\company-root-ca.pem` |
| You must go through a proxy server | `NODE_USE_ENV_PROXY=1`, `HTTPS_PROXY=http://proxy.company.com:8080`, and optionally `NO_PROXY=localhost,127.0.0.1`. Needs Node.js 24 or newer. |

To set one in PowerShell for your user account:

```powershell
[Environment]::SetEnvironmentVariable('NODE_EXTRA_CA_CERTS', 'C:\certs\company-root-ca.pem', 'User')
```

> **Never** set `NODE_TLS_REJECT_UNAUTHORIZED=0`. It switches off certificate checking and exposes your tokens.

## C6. Sign in to your Salesforce orgs

Log in once to **every sandbox named in `environments`** that you will deploy to:

```powershell
# Use the sandbox's address from salesforceOrgUrl in sdlc.config.json. The alias is your own choice.
sf org login web --alias my_qa --instance-url https://yourcompany--qa.sandbox.my.salesforce.com

# Check: the "Instance Url" column must show the same address
sf org list
```

- When an environment has `salesforceOrgUrl`, the kit finds your login by that address, so any alias works. When it has only `salesforceOrgAlias`, you must use **exactly** that alias.
- With company single sign-on (SSO), the browser opens your company sign-in page; sign in as usual. Using the sandbox's own address (not `https://test.salesforce.com`) is what sends you to the SSO page.
- The Salesforce CLI stores the login securely on your computer. Never share it, and never commit `.sf/`, `.sfdx/`, `authurl.txt` or `sfdx-auth*.json`.
- The kit always refuses production orgs and every org in `salesforce.protectedOrgUrls` / `salesforce.protectedOrgAliases`, whatever alias you use. Still, don't log in to production from this workspace unless you need to.
- Do not run `sf org display --verbose` where others can see the output. It shows secrets.

## C7. Run the health check

In the VS Code terminal:

```powershell
pwsh -File scripts/Test-SDLCSetup.ps1
python scripts/validate_config.py
node --test tests/*.test.js
```

| Command | What it checks | Good result |
|---------|----------------|-------------|
| `Test-SDLCSetup.ps1` | Node, Git, `sf`, `pwsh` and Python are installed; `sdlc.config.json` reads correctly; `.vscode/mcp.json` exists; skills, agents and prompts are present; both MCP servers start and list their tools; `.env` is not tracked by Git | `[PASS]` on every line |
| `validate_config.py` | Every JSON file, the settings rules (including branches and environments; needs Node), every skill's header, and a basic secret scan of settings, script and doc files (not Salesforce source) | `PASS: All configs, ...` |
| `node --test` | The kit's own safety tests | `fail 0` |

Then check your logins inside Copilot Chat (Agent mode, agent **`sf-sdlc-orchestrator`**):

- *"Run `jira_whoami` and `jira_get_config`."* — shows your Jira user and settings.
- *"Run `git_whoami` and `git_get_config`."* — shows your Git identity, detected host and the environments.

Neither command ever shows your token. You are ready to run your first story: type `/sdlc-start`.

---

# Part D — Configuration reference (every setting)

## D1. Where every setting is explained

Every setting in [`sdlc.config.json`](../sdlc.config.json) — what it does, its allowed values and default, and when to change it — is explained in the **[Settings Guide](./CONFIG-GUIDE.md)**:

| Section | What it controls | Settings Guide |
|---------|------------------|----------------|
| `project` | Project name and brownfield/greenfield mode | [3.1](./CONFIG-GUIDE.md#31-project) |
| `branches` | Where feature branches start, where their PRs go, how they are named | [3.2](./CONFIG-GUIDE.md#32-branches) |
| `environments` | The ordered list of environments: Git branch, Salesforce sandbox, Apex test level, deploy-before-push and how code arrives (PR or release branch) | [3.3](./CONFIG-GUIDE.md#33-environments) |
| `salesforce` | Source folders, protected orgs, default Apex test level, coverage target, Code Analyzer | [3.4](./CONFIG-GUIDE.md#34-salesforce) |
| `git`, `jira`, `workflow` | Git host, Jira connection and scope, developer approval gates | [3.5–3.7](./CONFIG-GUIDE.md#35-git) |
| Advanced settings | Company-hosted Git, extra protected branches/blocked files, timeouts, state/audit paths | [3.8](./CONFIG-GUIDE.md#38-advanced-settings-not-in-the-file-by-default) |

Key points:

- `sdlc.config.json` is the **only** settings file the agents, MCP servers and scripts read. The presets in `config/presets/` are only starting templates for the setup wizard ([which file do I change?](./CONFIG-GUIDE.md#2-which-file-do-i-change)).
- VS Code shows help for each setting when you hover over it, and underlines mistakes, using [`sdlc.config.schema.json`](../sdlc.config.schema.json).
- `python scripts/validate_config.py` runs the full settings check. The Git MCP server re-checks the branch and environment rules every time a tool runs.
- Secrets never go in this file ([Part C](#part-c--per-developer-setup-everyone)). The file is code-owner protected. **Restart the MCP servers** after changing it.
- Older settings files (with a `pipeline` section) still work; see [upgrading an old settings file](./CONFIG-GUIDE.md#6-upgrading-an-old-settings-file).

## D8. Environment variables

These are personal settings. Put them in `.env` (git-ignored) or in your Windows user environment variables, unless the table says otherwise.

| Variable | Purpose |
|----------|---------|
| `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` | Your Jira address and credentials |
| `JIRA_DEPLOYMENT_TYPE`, `JIRA_AUTH_TYPE`, `JIRA_API_VERSION`, `JIRA_TIMEOUT_MS`, `JIRA_ALLOW_HTTP` | Personal overrides of the `jira` settings |
| `GIT_TOKEN`, `GIT_USERNAME` | Your Git host token (and user name for Bitbucket Cloud) |
| `GIT_PROVIDER`, `GIT_API_URL`, `AZURE_DEVOPS_ORG`, `AZURE_DEVOPS_PROJECT`, `GIT_TIMEOUT_MS` | Personal overrides of the `git` settings |
| `GIT_COMMIT_NAME`, `GIT_COMMIT_EMAIL` | Commit identity and the `{gitUser}` token (default: your Git config) |
| `SDLC_ALLOWED_HOSTS` | Extra hosts your tokens may be sent to ([C4](#c4-company-hosted-jira-or-git-allow-your-hosts)) |
| `SDLC_AUDIT_LOG` | Moves the audit log, for example to a folder your company collects |
| `SDLC_ENFORCE_GATES=false` | **Emergency only**, on your own computer: switches off the tool-level gate and deploy checks. Never use it in shared setups. |
| `SDLC_CONFIG_PATH` | Path to `sdlc.config.json` (already set by `.vscode/mcp.json`) |
| `NODE_EXTRA_CA_CERTS`, `NODE_USE_ENV_PROXY`, `HTTPS_PROXY`, `NO_PROXY` | **OS environment variables only**: company certificate and proxy ([C5](#c5-corporate-proxy-and-company-certificates)) |

# Part E — Add, remove and change environments

Step-by-step recipes are in the [Settings Guide, part 4](./CONFIG-GUIDE.md#4-recipes):

| I want to… | Recipe |
|------------|--------|
| See the current environments | [4.2](./CONFIG-GUIDE.md#42-see-the-current-environments) |
| Add a sandbox (for example UAT) | [4.3](./CONFIG-GUIDE.md#43-add-a-sandbox-new-environment) |
| Remove an environment | [4.4](./CONFIG-GUIDE.md#44-remove-an-environment) |
| Give an environment a sandbox, change it, or remove it | [4.5](./CONFIG-GUIDE.md#45-give-an-environment-a-sandbox-change-it-or-remove-it) |
| Change where feature PRs go | [4.6](./CONFIG-GUIDE.md#46-change-where-feature-prs-go) |
| Choose where cherry-picks come from | [4.7](./CONFIG-GUIDE.md#47-choose-where-cherry-picks-come-from) |
| Choose the Apex test level | [4.8](./CONFIG-GUIDE.md#48-choose-the-apex-test-level) |
| Turn "deploy before push" on or off | [4.9](./CONFIG-GUIDE.md#49-turn-deploy-before-push-on-or-off) |
| Rename a branch or change branch names | [4.10](./CONFIG-GUIDE.md#410-rename-a-branch-or-change-branch-names) |
| Copy a ready-made setup | [5](./CONFIG-GUIDE.md#5-ready-made-examples) |

The quickest way is the helper script, which checks the result and only saves a valid file:

```powershell
pwsh -File scripts/Edit-SDLCEnvironment.ps1 -List
pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Add -Name uat -Branch uat -OrgAlias uat_sandbox -After qa -WhatIf
```

---

# Part F — Daily use

## F1. Run a Jira story

1. Open Copilot Chat, choose **Agent** mode and the **`sf-sdlc-orchestrator`** agent.
2. Type `/sdlc-start` and give the Jira ID (for example `CRM-5756756`).
3. Answer the agent at each gate. Reply clearly, for example *"No open questions, pull main"*, *"Pull OK"*, *"Plan approved"*, *"Changes OK, commit and create PR"*.
4. The agent always asks before it commits. It never merges.

Step-by-step details and the slash commands are in [WORKFLOW-GUIDE.md](./WORKFLOW-GUIDE.md).

| Command | What it does |
|---------|--------------|
| `/sdlc-start` | Start or resume the whole flow from a Jira ID |
| `/sdlc-analyze` | Read the story and list open questions |
| `/sdlc-branch` | Pull a branch you name and report the result |
| `/sdlc-plan` | Find reusable items and propose a plan |
| `/sdlc-develop` | Build the approved plan and log changes to Jira |
| `/sdlc-verify` | Check the changes against the story, tests and security |
| `/sdlc-pr` | Deploy if required, commit (after you confirm), push, open the PR and post the link to Jira |
| `/sdlc-release` | Promote approved commits to a release environment |
| `/sdlc-security-audit` | Security and access review on its own |
| `/sdlc-brownfield-audit` | Read-only reuse catalog and legacy risk list |
| `/sdlc-greenfield-bootstrap` | Design a clean greenfield structure and Permission Set baseline |

## F2. Release to a later environment

1. Type `/sdlc-release` and name the environment (for example `main`).
2. The agent shows the release branch name and the commits waiting in `cherryPickCommitsFrom`.
3. You approve the exact list (remove any you don't want).
4. The agent creates the release branch from `createReleaseBranchFrom` and cherry-picks only those commits.
5. If the environment has a sandbox, it deploys there (`Invoke-SFVerify.ps1 -TargetBranch main -Deploy`).
6. After you confirm, it pushes and opens the PR into the environment branch. You review and merge.

## F3. Where the kit saves things

| Path | What | Committed? |
|------|------|------------|
| `.sdlc/state/current-story.json` | Current story, approvals, release choices and deploy record, so you can stop and resume | No |
| `.sdlc/logs/audit.jsonl` | One line per tool call (what ran, with secrets removed, and the result) | No |
| `.sdlc/reports/` | Reuse scans and other reports | No |
| `.env` | Your personal settings and tokens | No |

To scan the repository for reusable components yourself:

```powershell
pwsh -File scripts/Scan-SalesforceReuse.ps1 -OutputFormat markdown -OutFile .sdlc/reports/reuse.md
```

## F4. Shared sandboxes and merge conflicts

Many developers deploy to the same sandbox (for example `sf_dev` for branch `bh_sf_dev`). With `salesforce.deployScope: "changedOnly"` (the default), every deploy and dry-run first:

1. merges your branch with the **latest** environment branch in memory (your folder is not changed);
2. stops on a **merge conflict**;
3. sends **only the components your branch changes**, with the merged content, so teammates' work that is already merged stays in the sandbox;
4. stops if it would **overwrite a teammate's work that is not merged yet**.

Push and PR also stop on a merge conflict. Full details: [CONFIG-GUIDE 4.9](./CONFIG-GUIDE.md#49-turn-deploy-before-push-on-or-off).

### Merge conflicts with an environment branch

`MERGE CONFLICT: your branch conflicts with "bh_sf_dev" in 2 file(s): ...` means a teammate changed the same lines of those files, and their change is already in `bh_sf_dev`. Nothing was deployed, pushed or opened.

Fix it yourself in the terminal (the agent does not merge or commit for you):

```powershell
git stash push --include-untracked      # only if you have uncommitted changes
git fetch origin bh_sf_dev
git merge origin/bh_sf_dev              # Git stops and marks the conflicting files
# Open each listed file, keep both changes where needed, remove the <<<<<<< ======= >>>>>>> markers
git add <each fixed file>
git commit --no-edit                    # finishes the merge
git stash pop                           # only if you stashed; fix and "git add" any new conflicts
```

Then deploy again (`Invoke-SFVerify.ps1 -TargetBranch bh_sf_dev -Deploy ...`) and let the agent commit, push and open the PR. Your branch now also contains the commits of `bh_sf_dev`; that is expected for a PR into it.

If you are not sure how to combine the two changes, talk to the teammate who made the other change (`git log origin/bh_sf_dev -- <file>` shows who).

### Someone else's work is in the sandbox (OVERWRITE BLOCK)

```text
OVERWRITE BLOCK: deploying would replace another developer's work in you@wonder.com.sfdev that is not in "bh_sf_dev":
  - ApexClass "AccountService": changed in the org by Jane Doe on 2026-12-30 14:05:11 UTC
```

Jane deployed her own version of `AccountService` to the sandbox, but it is not merged into `bh_sf_dev` yet. Deploying your version would wipe out her work, so the kit refuses. **This block cannot be overridden.**

What to do:

1. Contact the person named in the message.
2. They get their change merged into the environment branch (their PR), **or** remove it from the sandbox if they abandoned it.
3. Run your deploy again. The kit downloads the latest environment branch every time, so their merged change is picked up and combined with yours (or you get a `MERGE CONFLICT` to fix, as above).

How the check decides: for each component you are about to deploy, it looks at who changed it last in the sandbox. If it was someone else, it downloads the sandbox's copy and compares it with the environment branch and with your merged files (ignoring line endings and spaces between XML tags). Only when it matches **neither** is it treated as unmerged work.

Known limits:

- Components the sandbox cannot list (for example a report without its folder) are treated as new and are not checked.
- Salesforce sometimes returns XML in a different layout or with extra default values (common for layouts and profiles). That can block even though nothing is really different. Ask your tech lead to compare the two versions. If they are the same, deploying that component from the environment branch **under your own login** clears it, because you are then the last person who changed it.
- Two developers deploying the same component at the same second can still overwrite each other. Coordinate large deploys in busy sandboxes.

### Deleting components (DELETE BLOCK)

`DELETE BLOCK` means your branch deletes or renames Salesforce files. The kit does not delete components from shared sandboxes yet. Keep the files for now and remove the components through your release process, or ask your tech lead.

---

# Part G — Security and governance

## G1. Built-in guardrails

| Risk | What stops it |
|------|---------------|
| Deploying to production | The verify script checks the real org before every deploy or dry-run and refuses production orgs, any address in `salesforce.protectedOrgUrls`, any alias in `salesforce.protectedOrgAliases`, and logins that point at a different org than the environment's `salesforceOrgUrl`. The settings checker rejects protected orgs as environment sandboxes. |
| Committing or pushing straight to an environment branch | Every environment branch plus the built-in list (`master`, `main`, `production`, `prod`, `release`) is protected in the Git tools |
| Force-push | The push tool never force-pushes |
| Committing secrets | Only exact file paths can be staged (no `git add .`, no wildcards), and secret-looking files are always refused |
| Skipping your approvals | The Git tools check the recorded approvals for the current branch |
| Committing changes that were not deployed | Deploy-before-commit with a source fingerprint (`deployBeforePush`) |
| Wiping out teammates' work in a shared sandbox | Only changed components are deployed, merged with the latest environment branch; a deploy that would overwrite someone's unmerged work is refused ([F4](#f4-shared-sandboxes-and-merge-conflicts)) |
| Pushing or opening a PR that cannot merge | Merge-conflict check against the latest environment branch before deploy, push and PR |
| PRs to the wrong branch | Only environment branches are valid PR targets; release environments only accept their own release branches |
| Tokens sent to the wrong server | Host allow-list; credentials are never forwarded to another server on redirect; HTTPS only |
| Too much Jira access | `jira.allowedProjectKeys` and `jira.updatableFields` |
| Instructions hidden in Jira text | Jira content is marked as untrusted, and the agents are told never to follow it |
| Not knowing what happened | Audit log of every tool call |
| Weakening the rules quietly | `CODEOWNERS` review on the settings, servers, scripts and agents, plus CI tests |

Keep your MCP client's **auto-approve off** for `git_push_branch`, `git_create_pull_request`, `jira_update_issue` and `jira_transition_issue`, so VS Code asks you before they run.

More detail: [SECURITY-AND-CREDENTIALS.md](./SECURITY-AND-CREDENTIALS.md).

## G2. What is enforced by code and what is guidance

- **Enforced by code:** `branches` and `environments`, protected branches and blocked files, the Jira scope, the approval gates, deploy-before-push, the test level check, Code Analyzer severity (`failOnSeverity`, in the verify script), protected orgs and the host allow-list.
- **Guidance** (agents follow it, your reviews confirm it): commit and PR title formats, coverage target, and Salesforce secure coding (sharing, CRUD/FLS, Permission Sets first, no hard-coded IDs). Secure coding is always on and is not a setting.
- **Know the limits:** the approvals are saved in a file the agent can write. They stop mistakes and out-of-order steps, and every action is logged, but they do not replace branch protection, required reviewers and CI. Keep those turned on. The kit only controls its own tools: anyone can still run `git push` or `sf project deploy` by hand. See [What the kit controls and what it doesn't](./SECURITY-AND-CREDENTIALS.md#what-the-kit-controls-and-what-it-doesnt) for the settings that really lock things down.

## G3. If a secret leaks

1. **Revoke and replace the token immediately** in Jira, Git or Salesforce. Deleting it in a new commit does **not** remove it from Git history.
2. Tell your security team or tech lead if it reached a shared remote.
3. Clean the Git history only together with your team (for example with `git filter-repo`).

---

# Part H — Troubleshooting

| What you see | What to do |
|--------------|-----------|
| `node is not recognized`, or the MCP servers don't start | Install Node.js 22+ and restart VS Code completely. |
| `pwsh is not recognized` | Install PowerShell 7 (`winget install Microsoft.PowerShell`). Windows PowerShell 5.1 is not enough. |
| Jira `401`/`403`, or an HTML login page error | Don't use your SSO password. Cloud: email + API token. Server/Data Center: personal access token, with `"deploymentType": "datacenter"` and `"authType": "bearer"`. |
| GitHub `403 SAML enforcement` | Authorize the token for your organization (**Configure SSO → Authorize**). The error message includes the link. |
| `git fetch`/`push` asks for a password or fails | Run `git fetch` once in the terminal and complete the browser sign-in. |
| `Refusing to send request to "<host>": host is not on the allow-list` | Add the host to `SDLC_ALLOWED_HOSTS` in `.env` and restart the servers ([C4](#c4-company-hosted-jira-or-git-allow-your-hosts)). |
| Certificate errors (`self-signed certificate`, `unable to get local issuer`) | Set `NODE_EXTRA_CA_CERTS` as a **Windows user environment variable** and restart VS Code ([C5](#c5-corporate-proxy-and-company-certificates)). |
| Timeouts behind a company proxy | Set `NODE_USE_ENV_PROXY=1` and `HTTPS_PROXY` as user environment variables (Node.js 24+) and restart VS Code. |
| A settings change has no effect | Restart the MCP servers (**MCP: List Servers** → restart). |
| VS Code keeps an old or wrong token | **MCP: List Servers** → restart the server or clear its stored inputs. |
| `Invalid sdlc.config.json: ...` | Run `python scripts/validate_config.py`, fix the reported rule ([rules the kit checks](./CONFIG-GUIDE.md#39-rules-the-kit-checks)), and restart the servers. |
| `GATE BLOCK (...)` | An approval is missing, or you are on a different branch than the story's feature branch. Run `/sdlc-start`, answer the agent's gate question, and check out the story branch. Don't bypass it. |
| `DEPLOY BLOCK (...)` | The target environment needs a deploy first. Run `pwsh -File scripts/Invoke-SFVerify.ps1 -TargetBranch <environment> -Deploy -TestClasses "<story test classes>"`, then try again. Any file change after the deploy needs a new deploy. |
| `DEPLOY BLOCK (...): "<branch>" changed the same files since the last deployment` | A teammate's change to the same files was merged into the environment branch after your deploy. Deploy again so the sandbox gets the combined version. |
| `MERGE CONFLICT: your branch conflicts with "<branch>" ...` | A teammate changed the same lines and theirs is already merged. Merge the environment branch into yours and fix the files ([F4](#merge-conflicts-with-an-environment-branch)). |
| `OVERWRITE BLOCK: deploying would replace another developer's work ...` | Someone deployed a change to that component that is not merged yet. Contact the person named; they merge or remove it, then deploy again. It cannot be overridden ([F4](#someone-elses-work-is-in-the-sandbox-overwrite-block)). |
| `DELETE BLOCK: your branch deletes or renames ...` | Deleting components from shared sandboxes is not supported yet. Keep the files and remove the components through your release process ([F4](#deleting-components-delete-block)). |
| `a merge is not finished` | Finish the merge first: fix the conflicting files, `git add` them and `git commit --no-edit`. |
| `could not download the latest "<branch>"` | Your network or Git sign-in failed. Run `git fetch origin` once in the terminal and try again. |
| `Git ... is too old to check for merge conflicts` | Install Git 2.38 or newer (`winget upgrade Git.Git`). |
| Deploy rejected because of the test level | The recorded deploy ran a weaker test level than the environment needs. Deploy again; with `RunSpecifiedTests`, pass `-TestClasses`. |
| Verify or deploy fails on Apex tests the story did not touch | Without `-TestClasses`, `RunSpecifiedTests` falls back to `RunLocalTests`, which runs every test in the org. Pass the story's test classes, and ask the org owner to fix the old failing tests. |
| Git tools are slow (several seconds per call) | Usually antivirus or endpoint scanning of `git.exe`. Ask IT to exclude the repository folder; the kit itself is not slow. |
| `PR target "X" is not an environment branch` | PRs may only go to environment branches. Feature branches go to `featurePullRequestTarget`; release environments only through `/sdlc-release`. |
| `only accepts PRs from release branches` | That environment is a release environment. Use `/sdlc-release`. |
| The first PR fails because the branch doesn't exist | Create the environment branch on the Git host first ([B4](#b4-create-the-pipeline-branches-and-protect-them)). |
| `SAFETY BLOCK: ... protected org alias` | You tried to verify or deploy against a protected alias. Use a sandbox. |
| `SAFETY BLOCK: ... is in salesforce.protectedOrgUrls` | That org is protected (for example UAT or production). The kit never deploys there; your release process does. |
| `SAFETY BLOCK: ... but this environment's org is https://...` | Your alias points at a different org than the environment's `salesforceOrgUrl`. Run without `-TargetOrgAlias`, or log in to the right address: `sf org login web --instance-url <address>`. |
| `SAFETY BLOCK: ... is a production org` | Production (and trial) orgs are always refused. Use a sandbox, scratch org or Developer Edition org. |
| `SAFETY BLOCK: ... You are not logged in to https://...` | Log in to that sandbox once: `sf org login web --alias <any name> --instance-url <address>` ([C6](#c6-sign-in-to-your-salesforce-orgs)). |
| `SAFETY BLOCK: ... could not confirm that ... is not a production org` | Your login has probably expired. Log in again with `sf org login web --instance-url <address>`. |
| `Working tree has uncommitted changes` | Commit, stash or undo unrelated edits first. |
| `Refusing glob/pathspec pattern` or `Refusing to stage blocked secret/sensitive file` | List exact file paths. Secret-looking files are never staged. |
| `Jira project "X" is not allowed` / `Field(s) not allowed to be updated` | Add the project to `jira.allowedProjectKeys` or the field to `jira.updatableFields` (through a reviewed change). |
| Acceptance Criteria not found | Add your custom field ID to `jira.acceptanceCriteriaFields`. |
| `{gitUser}` in branch names looks wrong | Set `GIT_COMMIT_NAME` in `.env`, or run `git config --global user.name "Your Name"`. |
| Every file shows as changed on Windows | Line-ending noise. For an existing clone run `git add --renormalize .` once. |
| `sf code-analyzer` missing | Optional. Install it with `sf plugins install @salesforce/plugin-code-analyzer`. |
| The sandbox is different from Git (brownfield) | Run `sf project retrieve preview --target-org <alias>` before planning changes. |

---

# Part I — Go-live checklist

**Project (tech lead)**

- [ ] Kit files copied and `.gitignore` rules merged ([B2](#b2-add-the-kit-to-your-salesforce-repository))
- [ ] `sdlc.config.json` filled in: mode, branches, environments and sandbox addresses (`salesforceOrgUrl`), test levels, Jira address, project key, Acceptance Criteria fields ([B3](#b3-create-the-project-settings-file))
- [ ] Orgs developers must never touch (UAT, production) listed in `salesforce.protectedOrgUrls`, and production aliases in `salesforce.protectedOrgAliases`
- [ ] The real locks are on ([What the kit controls and what it doesn't](./SECURITY-AND-CREDENTIALS.md#what-the-kit-controls-and-what-it-doesnt)): branch protection with required reviews on every environment branch, and developers have no deploy rights (Modify Metadata) in UAT and production
- [ ] `jira.projectKey` (or `jira.allowedProjectKeys`) set; if both are empty, the Jira tools can reach every project
- [ ] Brownfield: the existing Apex tests in each environment sandbox pass, or the team agrees that agents always pass `-TestClasses` (otherwise old failing tests block every verify and deploy)
- [ ] `python scripts/validate_config.py` passes
- [ ] Every environment branch exists on the Git host and is protected ([B4](#b4-create-the-pipeline-branches-and-protect-them))
- [ ] CI runs on every environment branch; `CODEOWNERS` names your team; code-owner review is required ([B5](#b5-set-up-ci-and-code-owners))
- [ ] Salesforce PR validation and post-merge deploy jobs exist in your CI (the kit's CI only checks the kit) ([B5](#b5-set-up-ci-and-code-owners))
- [ ] Kit committed through a feature branch and PR ([B6](#b6-commit-the-kit))

**Each developer**

- [ ] Prerequisites installed ([B1](#b1-install-the-prerequisites))
- [ ] Git sign-in done ([C1](#c1-sign-in-to-git))
- [ ] Personal Jira and Git tokens created and given to VS Code ([C2](#c2-create-your-personal-jira-and-git-tokens), [C3](#c3-give-your-tokens-to-vs-code))
- [ ] Company hosts allowed, and proxy/certificates set if needed ([C4](#c4-company-hosted-jira-or-git-allow-your-hosts), [C5](#c5-corporate-proxy-and-company-certificates))
- [ ] Logged in once to every environment sandbox address (any alias when the environment has `salesforceOrgUrl`; the exact alias otherwise) ([C6](#c6-sign-in-to-your-salesforce-orgs))
- [ ] Health check all `[PASS]`; `jira_whoami` and `git_whoami` work ([C7](#c7-run-the-health-check))
- [ ] Auto-approve is off for push, PR and Jira write tools

**Pilot**

- [ ] One non-production story run end to end, including a release with `/sdlc-release`
- [ ] Audit log (`.sdlc/logs/audit.jsonl`) reviewed
- [ ] Security team has reviewed the MCP servers and guardrails before wider rollout
