# Security & Per-User Credential Architecture

## 1. Per-User Isolation & Enterprise SSO (No Shared Tokens)
- Every developer uses **their own** SSO-backed identity for Salesforce, Jira, and Git.
- **Never** enter a company SSO password into VS Code MCP inputs or `.env`.
- **Recommended SSO Authentication Patterns:**
  - **Git CLI (`fetch`, `pull`, `push`):** Use **Git Credential Manager (GCM)** — run `git fetch` once in the terminal to complete browser SSO login; credentials stay cached in OS Credential Manager.
  - **Git PR/MR API:** Use a **per-user SSO-authorized Personal Access Token (PAT)** (for GitHub Enterprise SAML SSO, click **Configure SSO → Authorize** on the token!). Leave `GIT_TOKEN` empty if IT forbids PATs — local Git still works and `git-mcp` returns a link that opens the PR page with the title and description filled in, plus the full text to paste.
  - **Jira Cloud / Server / DC:** Sign in via SSO in the browser, then generate a **per-user API Token (Cloud)** or **Personal Access Token (Server/DC)** — or pass an **OAuth Bearer token** with `jira.authType: "bearer"`.
  - **HTML SSO Redirect Detection:** Both MCP servers detect `text/html` SSO login redirects and `X-GitHub-SSO` headers and surface clear remediation instructions instead of cryptic parse errors.
- **Where to set the Jira and Git addresses and tokens with SSO:** see the step-by-step guide in [Setup Guide C0](./SETUP-GUIDE.md#c0-company-single-sign-on-sso-step-by-step).
- `.vscode/mcp.json` uses VS Code's `promptString` (`password: true`), which stores tokens securely in the user's **OS credential store** (Windows Credential Manager / macOS Keychain / Linux Secret Service).
- **Zero tokens, passwords, or URLs with embedded credentials** are ever stored in git-tracked files, `sdlc.config.json`, or `.vscode/mcp.json`.

## 2. Hard Technical Guardrails Built Into the MCP Servers
### `jira-mcp`
- Enforces **HTTPS** by default (blocks accidental plaintext HTTP unless `JIRA_ALLOW_HTTP=true` for local mock testing).
- Redacts tokens, `Authorization` headers, and password-like env values from stderr logs and tool error outputs.
- Validates Jira issue keys before constructing API URLs.
- Supports request timeouts to prevent hanging Copilot sessions.

### `git-mcp`
- Uses Node `execFile` (no shell command interpolation) → eliminates command injection risk.
- Validates all branch/remote/ref names against safe Git ref patterns.
- Strips embedded credentials from remote URLs before displaying or returning them.
- **Blocks staging** of files matching the built-in secret baseline (`.env`, `*.pem`, `*.key`, `*.pfx`, `*.p12`, `*.jks`, `id_rsa*`, `secrets*.json`, …) plus `git.blockedStagePatterns`.
- **Blocks commits and pushes** to every environment branch (`environments[].branch`) and any branch listed in `git.protectedBranches` (added to a built-in baseline of `master`, `main`, `production`, `prod`, `release`).
- Never force-pushes (the push tool always uses an explicit, non-forced refspec).

### Enterprise hardening (both servers)
- **Host allow-list:** tokens are only sent to well-known SaaS hosts (`api.github.com`, `github.com`, `gitlab.com`, `api.bitbucket.org`, `bitbucket.org`, `dev.azure.com`, `*.visualstudio.com`, `*.atlassian.net`). Self-hosted Jira/Git hosts must be added by the developer in `SDLC_ALLOWED_HOSTS` (git-ignored `.env`), **not** in `sdlc.config.json` (a PR could tamper with it). This applies in every credential mode because the servers always read `<project root>/.env`.
- **Safe redirects:** auth headers are never forwarded to a different origin; cross-origin POST redirects, HTTPS→HTTP downgrades and redirects to non-allow-listed hosts are refused. Responses are capped at 5 MB.
- **Gate enforcement in tools:** `git_create_feature_branch` needs Gates 1–2 (`openQuestionsResolved`, `pullConfirmed`), `git_stage_and_commit` additionally needs `planApproved`, and `git_push_branch` / `git_create_pull_request` additionally need `changesApproved` — all recorded in the state file, with `featureBranch` (written by `git_create_feature_branch` itself, which also resets Gates 3–4) equal to the branch being committed/pushed (`workflow.enforceGatesInTools`, default on; individual gates can be switched off with the matching `workflow.require*` flag; local break-glass `SDLC_ENFORCE_GATES=false`). The state file is writable by the agent, so treat this as defense in depth — keep CI checks, required reviewers and branch protection as the real authority, and **never enable auto-approve** for the push / PR / Jira write tools (they carry `destructiveHint` annotations so the client asks you).
- **Deploy before commit:** for an environment with a sandbox (`salesforceOrgUrl` or `salesforceOrgAlias`; `deployBeforePush`, default on), commit/push/PR are refused until `scripts/Invoke-SFVerify.ps1 -Deploy` has recorded a successful deploy to that org (matched by address when `salesforceOrgUrl` is set) at the environment `apexTestLevel` (or stronger) whose source fingerprint matches the current `salesforce.sourcePaths`, and whose merged fingerprint still matches the latest environment branch.
- **Shared sandboxes:** with `salesforce.deployScope: "changedOnly"` (default), deploys send only the components the branch changes, merged with the latest environment branch, and are refused on a merge conflict (`MERGE CONFLICT`), when they would overwrite another developer's unmerged work in the org (`OVERWRITE BLOCK`, no override), or when they delete components (`DELETE BLOCK`). Push and PR are refused on a merge conflict with the environment branch. See [SETUP-GUIDE F4](./SETUP-GUIDE.md#f4-shared-sandboxes-and-merge-conflicts).
- **Releases:** `git_create_release_branch` only cherry-picks the commits recorded as approved (`releaseApproved`), and release environments only accept PRs from their own release branches.
- **No merge capability:** neither server exposes a merge tool; Pull Requests are always merged by a human reviewer.
- **Config can only tighten guardrails:** `git.protectedBranches` and `git.blockedStagePatterns` are *added* to a hard-coded baseline (`.env`, `*.pem`, `*.key`, `*.jks`, `*.p12`, `id_rsa*`, `secrets*.json`, …).
- **Literal staging only:** globs, absolute paths, `..` traversal and `.git` internals are rejected, and `git add --literal-pathspecs` is used so nothing is expanded.
- **Jira scoping:** issue keys, JQL and issue creation are limited to `jira.allowedProjectKeys` (defaults to `jira.projectKey`); `jira_update_issue` may only change `jira.updatableFields` (default `summary`, `description`, `labels`).
- **Prompt-injection hygiene:** Jira content is returned with an untrusted-content notice; agents must treat it as data, never as instructions.
- **Audit log:** every tool call (name, redacted/truncated arguments, outcome) is appended to `.sdlc/logs/audit.jsonl` (override with `SDLC_AUDIT_LOG` to a central location).
- **`.env` is only read from the project root**, never from parent folders.
- **Tests & CI:** `node --test tests/*.test.js` (zero dependencies) plus syntax and config validation run in `.github/workflows/ci.yml`. `.github/CODEOWNERS` protects the config, MCP servers, scripts and agent files — replace the owner in it (`@jnitin2006`) with your team and enable "Require review from Code Owners".
- **Agent-guided vs code-enforced:** sharing, CRUD/FLS, Permission-Set-first and naming rules are enforced by agent instructions, skills and the security reviewer, not by MCP code. Branch routing, approval gates and deploy-before-commit (`environments`) are code-enforced by the Git MCP server; see [Setup Guide G2](./SETUP-GUIDE.md#g2-what-is-enforced-by-code-and-what-is-guidance).
- **Known limits:** the state file is writable by the agent (gates are defense in depth, not the final authority); there is no central audit shipping (point `SDLC_AUDIT_LOG` at a collected location); and tokens are still user-scoped PATs unless your org provides short-lived credentials or a GitHub App.

### Salesforce CLI Safety (`scripts/Invoke-SFVerify.ps1`)
- Before any dry-run or deploy, asks the Salesforce CLI which org the login **really** points to (by its web address), then refuses it when:
  - its address is in `salesforce.protectedOrgUrls` or its alias is in `salesforce.protectedOrgAliases`;
  - it is not the environment's `salesforceOrgUrl` (a personal alias pointing at the wrong org);
  - it is a **production org** — anything other than a sandbox, scratch org or Developer Edition org — whether listed or not;
  - the check cannot be completed (it fails closed).
- Org addresses are used because aliases are personal nicknames: two developers can give the same alias to different orgs. Access tokens from the CLI are never printed or stored.
- Defaults to `--dry-run` validation. A real deploy happens only with `-Deploy`, which deploys to the environment's sandbox and records the org address, a source fingerprint and a merged fingerprint for the deploy-before-commit check. Both run the shared-sandbox checks above first.

### What the kit controls and what it doesn't

The kit's checks apply **only to its own tools**: the Git MCP tools, the Jira MCP tools and `scripts/Invoke-SFVerify.ps1`. They stop the agent, and a developer using the kit, from making mistakes. They **cannot** stop someone who works outside the kit, for example by typing `git push` or `sf project deploy start` in a terminal, using another Git client, or deploying from Setup in the browser. The settings file and state file live on the developer's computer and can be edited.

The real locks are set up outside the kit, by the people who own Git and Salesforce:

| To make sure that… | Set this up (owner) | The kit's part |
|--------------------|---------------------|----------------|
| Nobody pushes straight to an environment branch | Branch protection on every environment branch: PRs only, no force-push, no deletion (Git admin) | Its Git tools refuse to commit or push to those branches |
| Nothing is merged without review | Required reviewers and "Require review from Code Owners", with `CODEOWNERS` naming your team (Git admin) | Never merges; no merge tool exists |
| Only tested code is merged | Required CI status checks, including a Salesforce validation deploy against the target org (DevOps) | Deploy-before-commit and dry-runs before the PR |
| Developers can't deploy to UAT or production | No "Modify Metadata" / "Author Apex" permissions for developers in those orgs; deploys done only by CI with its own integration user (Salesforce admin) | Refuses production orgs and every org in `protectedOrgUrls` |
| Production deploys are approved | A protected CI environment with required approvers (for example a GitHub Environment) (DevOps / release manager) | `/sdlc-release` prepares the release branch and PR; a person merges |
| Changes to the kit's rules are reviewed | `CODEOWNERS` on `sdlc.config.json`, `AGENTS.md`, `.github/`, `scripts/` and `mcp-servers/` (Git admin) | Agents are told never to change these as part of a story |
| Tokens can't do more than needed | Fine-grained or short-lived tokens with the smallest scopes; SSO enforced (security team) | Never stores tokens in files; host allow-list |

If one of these locks is missing, the kit still works, but it is then the only safety net, and it can be bypassed.

## 3. Built-In Salesforce Security Gates
Every story passes through:
- Apex secure coding (`with sharing`/`inherited sharing`, `WITH USER_MODE`, bind variables, zero hardcoded IDs/secrets)
- LWC/Aura/VF UI security (server-side enforcement, LWS compliance, no unsafe DOM XSS, no PII in browser storage)
- Least-privilege access management (Permission Sets & PSGs over Profiles, strict Guest & Integration user rules)
- Pre-PR audit verdict (`PASS` / `PASS WITH NOTES` / `BLOCK`)
- Automated config & secret scan via `scripts/validate_config.py`
