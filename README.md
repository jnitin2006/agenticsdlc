# Salesforce Agentic SDLC (Generic, Configurable, No Docker)

A reusable, configurable **Agentic SDLC kit for Salesforce** running in **VS Code with GitHub Copilot**. Supports **both brownfield and greenfield** Salesforce implementations, **any Jira** (Cloud or Server/Data Center), **any Git host** (GitHub, GitLab, Bitbucket, Azure DevOps, or generic Git CLI), and **per-user credentials** — with **zero Docker** and **zero npm installs**.

---

## End-to-End Flow

```mermaid
flowchart TD
    subgraph DEV["Developer"]
        D1["Prompt Copilot\n(With JIRA ID)"]
        Q1{"Open questions?"}
        D2["Answer on JIRA\n(Re-prompt agent)"]
        Q2{"Pull OK?"}
        D3["Fix pull issue\n(Re-prompt agent)"]
        Q3{"Plan OK?"}
        D4["Adjust plan\n(Re-prompt agent)"]
        Q4{"Changes OK?"}
        D5["Give feedback\n(Agent reworks)"]
    end

    subgraph AGT["Agent"]
        A1["Read JIRA story\n(Analyse vs org code)"]
        A2["List doubts\n(Or confirm none)"]
        A3["Pull branch\n(Named by Developer)"]
        A4["Report pull\n(Prompt Developer)"]
        A5["Feature branch\n(Created from base branch)"]
        A6["Scan org\n(Find reusable items)"]
        A7["Propose plan\n(Reuse before new)"]
        A8["Develop story\n(Reuse, org-aware)"]
        A9["Log to JIRA\n(Changes vs story)"]
        A10["Verify changes\n(Story, AC, org fit)"]
        A11["Show summary\n(Prompt Developer)"]
        A12["Create PR\n(To next branch)"]
    end

    D1 --> A1 --> A2 --> Q1
    Q1 -- Yes --> D2 --> A1
    Q1 -- No --> A3 --> A4 --> Q2
    Q2 -- No --> D3 --> A3
    Q2 -- Yes --> A5 --> A6 --> A7 --> Q3
    Q3 -- No --> D4 --> A7
    Q3 -- Yes --> A8 --> A9 --> A10 --> A11 --> Q4
    Q4 -- No --> D5 --> A8
    Q4 -- Yes --> A12
```

---

## Key Features

- **Zero-Dependency, No-Docker MCP Servers** (`mcp-servers/`)
  - **`jira-mcp`**: Works with **Jira Cloud (v3 + ADF)** and **Jira Server / Data Center (v2 + PAT/Basic)**.
  - **`git-mcp`**: Safe local `git` CLI (`execFile`) + REST PR/MR APIs for **GitHub**, **GitLab**, **Bitbucket Cloud/Server**, **Azure DevOps**, or **generic Git**.
  - **Per-User Credentials**: Every developer authenticates with their own token via VS Code secret prompts (OS keychain), OS env vars, or git-ignored `.env`.
- **Completely Configurable & Reusable**
  - Single config file: [`sdlc.config.json`](./sdlc.config.json) (with JSON Schema [`sdlc.config.schema.json`](./sdlc.config.schema.json)).
  - Presets for [`brownfield`](./config/presets/brownfield.sdlc.config.json) and [`greenfield`](./config/presets/greenfield.sdlc.config.json).
- **VS Code Copilot Native**
  - **6 Custom Agents** (`.github/agents/*.agent.md`): orchestrator, analyst, architect, developer, security reviewer, QA verifier.
  - **10 Slash-Command Prompts** (`.github/prompts/*.prompt.md`): `/sdlc-start` through `/sdlc-pr`, plus standalone security/brownfield/greenfield audits.
  - **5 Path-Scoped Instructions** (`.github/instructions/*.instructions.md`): auto-loaded for Apex, LWC, Aura, Flows/metadata, and security metadata.
  - **54 Original Salesforce Skills** (`.github/skills/*/SKILL.md`): covering every domain across all **275 entries** in `forcedotcom/sf-skills` (see [SF-SKILLS-COVERAGE-MAP.md](./docs/SF-SKILLS-COVERAGE-MAP.md)) — SDLC workflow, greenfield/brownfield, reuse discovery, Apex/testing/debugging, LWC/SLDS 2/a11y/RTL/LDS/GraphQL/TypeScript/mobile/UI bundles/CMS, Aura/VF legacy, data model/Flows/CMDT/apps/reports/Experience Cloud, integrations/eventing/CDC/ECA/OAuth/MCP, secure coding/access management/sharing ops/Data Mask/encryption/DSAR/Code Analyzer/ApexGuru/secrets, DX/metadata/DevOps/2GP packaging/sandboxes/tracing, Agentforce/Data 360/Models API, OmniStudio, Service Cloud Omni-Channel, Digital Engagement/ITSM, and industry verticals.
- **PowerShell 7 & Python 3.15 Utilities** (`scripts/`)
  - `Initialize-SDLC.ps1`, `Test-SDLCSetup.ps1`, `Scan-SalesforceReuse.ps1`, `Invoke-SFVerify.ps1`, and `validate_config.py`.

---

## 5-Minute Quick Start

1. **Configure your project** (brownfield or greenfield):
   ```powershell
   pwsh -File scripts/Initialize-SDLC.ps1
   ```
2. **Verify setup & test MCP handshakes** (no Docker required):
   ```powershell
   pwsh -File scripts/Test-SDLCSetup.ps1
   python scripts/validate_config.py
   ```
3. **Authenticate Salesforce CLI** with your own sandbox login:
   ```powershell
   sf org login web --alias <your-sandbox-alias>
   ```
4. **Open in VS Code**:
   - Accept recommended extensions (`.vscode/extensions.json`).
   - VS Code auto-discovers `.vscode/mcp.json` and prompts for **YOUR** Jira URL/email/token and Git token (stored in OS Secret Storage).
   - Open Copilot Chat, choose agent **`sf-sdlc-orchestrator`** (or run `/sdlc-start`), and enter your **JIRA ID**!

---

## Directory Structure

```text
.
├── .vscode/
│   ├── mcp.json                      # VS Code MCP config (per-user secret prompts, NO Docker)
│   ├── mcp.env-mode.example.json     # Alternative config if using OS env vars / .env
│   ├── settings.json                 # Enables Copilot agents, skills, instructions, prompts
│   └── extensions.json               # Recommended VS Code extensions
├── .github/
│   ├── copilot-instructions.md       # Always-on global SDLC & security instructions
│   ├── agents/                       # 6 specialized Copilot custom agents
│   ├── instructions/                 # 5 path-scoped *.instructions.md rules (applyTo)
│   ├── prompts/                      # 10 reusable /slash-command prompt workflows
│   └── skills/                       # 54 original Salesforce domain SKILL.md files
├── mcp-servers/
│   ├── shared/                       # Zero-dependency stdio MCP runtime, config loader, HTTP client
│   ├── jira-mcp/                     # Generic Jira Cloud & Server/DC MCP server
│   └── git-mcp/                      # Generic Git CLI + GitHub/GitLab/Bitbucket/AzDO MCP server
├── config/presets/                   # Brownfield & Greenfield presets + provider snippets
├── templates/                        # Standardized doubt, plan, JIRA log, verification, PR templates
├── scripts/                          # PowerShell 7 & Python 3.15 helper/verification scripts
├── docs/                             # Setup, configuration, workflow, security, and skills guides
├── sdlc.config.json                  # Central reusable project configuration
├── sdlc.config.schema.json           # JSON Schema for IDE validation & IntelliSense
├── .env.example                      # Per-user credential template (never commit .env!)
└── .gitignore                        # Protects secrets, local state, caches, and auth artifacts
```

---

## Documentation

- [Setup Guide](./docs/SETUP-GUIDE.md) — Prerequisites, VS Code MCP setup, per-user credential options
- [Configuration Guide](./docs/CONFIGURATION.md) — Every `sdlc.config.json` option + brownfield/greenfield reuse
- [Workflow Guide](./docs/WORKFLOW-GUIDE.md) — Step-by-step developer interaction across all 17 steps & 4 gates
- [Security & Credentials](./docs/SECURITY-AND-CREDENTIALS.md) — Zero-secret hygiene, corporate proxy/CA, guardrails
- [Skills Catalog](./docs/SKILLS-CATALOG.md) — Index of all 54 Salesforce skills
- [sf-skills Coverage Map](./docs/SF-SKILLS-COVERAGE-MAP.md) — Full 275-entry traceability matrix against `forcedotcom/sf-skills`

> **Note:** Inspired conceptually by Salesforce DX best practices; all skills, MCP servers, agents, instructions, and scripts in this repository are original and designed specifically for generic VS Code + Copilot Agentic SDLC workflows.
