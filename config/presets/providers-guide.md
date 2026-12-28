# Provider Credential & Configuration Snippets

Copy the snippet matching your Jira & Git platform into your **git-ignored `.env`** file (or enter the secret values when VS Code prompts via `.vscode/mcp.json`).

## Jira Cloud (Atlassian)
```env
JIRA_DEPLOYMENT_TYPE=cloud
JIRA_BASE_URL=https://your-org.atlassian.net
JIRA_AUTH_TYPE=basic
JIRA_EMAIL=you@company.com
JIRA_API_TOKEN=your-atlassian-api-token
```
Create your personal token at: https://id.atlassian.com/manage-profile/security/api-tokens

## Jira Server / Data Center (On-Premise)
```env
JIRA_DEPLOYMENT_TYPE=datacenter
JIRA_BASE_URL=https://jira.company.internal
JIRA_AUTH_TYPE=bearer
JIRA_API_TOKEN=your-personal-access-token
# Optional if corporate self-signed root CA:
# NODE_EXTRA_CA_CERTS=C:\certs\company-root-ca.pem
```

## GitHub / GitHub Enterprise Server
```env
GIT_PROVIDER=github
GIT_TOKEN=ghp_or_github_pat_with_repo_scope
# Only needed for GitHub Enterprise Server (auto-derived if remote matches):
# GIT_API_URL=https://github.company.internal/api/v3
```

## GitLab / Self-Hosted GitLab
```env
GIT_PROVIDER=gitlab
GIT_TOKEN=glpat_your_personal_access_token_with_api_scope
# Only needed for custom API base URL:
# GIT_API_URL=https://gitlab.company.internal/api/v4
```

## Bitbucket Cloud
```env
GIT_PROVIDER=bitbucket
GIT_USERNAME=your-bitbucket-username
GIT_TOKEN=your-app-password-with-pullrequests-write
```

## Bitbucket Server / Data Center
```env
GIT_PROVIDER=bitbucket-server
GIT_TOKEN=your-http-access-token
# GIT_API_URL=https://bitbucket.company.internal/rest/api/1.0
```

## Azure DevOps Repos
```env
GIT_PROVIDER=azure-devops
GIT_TOKEN=your-pat-with-code-readwrite
# Optional if remote URL uses custom alias:
# AZURE_DEVOPS_ORG=your-org
# AZURE_DEVOPS_PROJECT=your-project
```

## Generic Git Host (No PR API)
```env
GIT_PROVIDER=generic
```
All local git operations (status, pull, branch, diff, commit, push) still run via your local `git` CLI & credential manager. For PR creation, the MCP server returns a structured PR payload you can paste into your Git UI.
