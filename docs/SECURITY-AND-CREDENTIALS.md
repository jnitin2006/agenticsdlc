# Security & Per-User Credential Architecture

## 1. Per-User Isolation & Enterprise SSO (No Shared Tokens)
- Every developer uses **their own** SSO-backed identity for Salesforce, Jira, and Git.
- **Never** enter a company SSO password into VS Code MCP inputs or `.env`.
- **Recommended SSO Authentication Patterns:**
  - **Git CLI (`fetch`, `pull`, `push`):** Use **Git Credential Manager (GCM)** — run `git fetch` once in the terminal to complete browser SSO login; credentials stay cached in OS Credential Manager.
  - **Git PR/MR API:** Use a **per-user SSO-authorized Personal Access Token (PAT)** (for GitHub Enterprise SAML SSO, click **Configure SSO → Authorize** on the token!). Leave `GIT_TOKEN` empty if IT forbids PATs — local Git still works and `git-mcp` returns a manual PR payload.
  - **Jira Cloud / Server / DC:** Sign in via SSO in the browser, then generate a **per-user API Token (Cloud)** or **Personal Access Token (Server/DC)** — or pass an **OAuth Bearer token** with `jira.authType: "bearer"`.
  - **HTML SSO Redirect Detection:** Both MCP servers detect `text/html` SSO login redirects and `X-GitHub-SSO` headers and surface clear remediation instructions instead of cryptic parse errors.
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
- **Blocks staging** of files matching `git.blockedStagePatterns` (`.env`, `*.pem`, `*.key`, `*.pfx`, `authurl.txt`, `sfdx-auth*.json`).
- **Blocks commits and pushes** to any branch listed in `git.protectedBranches`.
- Disables force-push by policy (`allowForcePush: false`).

### Salesforce CLI Safety (`scripts/Invoke-SFVerify.ps1`)
- Refuses to execute deploy/verify commands against any org alias in `salesforce.protectedOrgAliases` (`prod`, `production`, etc.).
- Defaults to `--dry-run` validation.

## 3. Built-In Salesforce Security Gates
Every story passes through:
- Apex secure coding (`with sharing`/`inherited sharing`, `WITH USER_MODE`, bind variables, zero hardcoded IDs/secrets)
- LWC/Aura/VF UI security (server-side enforcement, LWS compliance, no unsafe DOM XSS, no PII in browser storage)
- Least-privilege access management (Permission Sets & PSGs over Profiles, strict Guest & Integration user rules)
- Pre-PR audit verdict (`PASS` / `PASS WITH NOTES` / `BLOCK`)
- Automated config & secret scan via `scripts/validate_config.py`
