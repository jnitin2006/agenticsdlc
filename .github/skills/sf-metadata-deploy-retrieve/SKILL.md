---
name: sf-metadata-deploy-retrieve
description: Use when deploying or retrieving Salesforce metadata, managing manifest package.xml files, running dry-run/quick deploys, handling destructive changes, and preventing source-vs-org drift.
---

# Metadata Deploy & Retrieve Operations

## 1. Safety Routing (Non-Prod vs Protected Orgs)
- Always check `sdlc.config.json` → `salesforce.protectedOrgUrls` and `salesforce.protectedOrgAliases` before running any deploy (`Invoke-SFVerify.ps1` also refuses production orgs automatically).
- **Non-prod (Dev/Sandbox/Scratch)**: default to `--dry-run` first; promote full deploy only with explicit developer confirmation.
- **Protected / Prod / Release orgs**: block direct agent deploys. Generate a validated manifest/PR artifact for CI/CD pipeline execution.

## 2. Manifest (`package.xml`) vs Source-Dir Deploys
- **Source-dir deploy** (`--source-dir`): ideal for feature branches containing only story metadata.
- **Manifest deploy** (`--manifest manifest/package.xml`): ideal for shared orgs, cherry-picked releases, and CI/CD artifacts.
- Keep `package.xml` `<version>` synchronized with `salesforce.apiVersion` in `sdlc.config.json`.
- For partial component updates (e.g., single custom field or validation rule), scope the manifest tightly rather than redeploying an entire object XML in `brownfield` orgs.

## 3. Core `sf` CLI Patterns
```powershell
# Preview drift before editing or deploying (read-only)
sf project retrieve preview --target-org <alias>
sf project deploy preview --source-dir force-app/main/default --target-org <alias>

# Retrieve specific components cleanly
sf project retrieve start --metadata ApexClass:AccountService,Flow:Case_RT_After_SetSLA --target-org <alias>

# Validate only (dry-run) with specified tests
sf project deploy start --manifest manifest/package.xml --target-org <alias> --dry-run --test-level RunSpecifiedTests --tests AccountServiceTest --wait 30

# Quick deploy after successful validate job (zero test re-run)
sf project deploy quick --job-id <0Af...> --target-org <alias>

# Cancel stuck deployment
sf project deploy cancel --job-id <0Af...> --target-org <alias>
```

## 4. Destructive Changes & Rollback Hygiene
- Never include `destructiveChanges.xml` automatically — require explicit developer approval and a verified backup retrieve first.
- Prefer **two-phase deprecation** in `brownfield` orgs (Phase 1: remove code references & deactivate; Phase 2: delete metadata in a subsequent release).
- Use `--ignore-conflicts` **only** when the developer explicitly confirms local source wins.
- Keep `sf project deploy report --job-id <id>` output handy for JIRA logs.

## 5. Deploy Order for New Metadata
When a story adds several dependent items, deploy them in dependency order (or together in one deploy) so references resolve:
1. Custom Objects, then their Fields (Master-Detail parents before children; Roll-Up Summary after the Master-Detail field).
2. Global Value Sets, Custom Metadata Types and records, Custom Labels.
3. Apex classes, then triggers.
4. Flows, LWC and Aura, Lightning pages and layouts.
5. Permission Sets and Permission Set Groups last, because they reference everything above.

## 6. Validate, Then Quick Deploy
- Validate first (`--dry-run`); a successful validation returns a job ID.
- If the org allows it, `sf project deploy quick --job-id <id>` deploys the validated package without re-running tests (valid for about 10 days and only while nothing changes in between).
- In this kit, the agent always deploys through `scripts/Invoke-SFVerify.ps1`, which records the deployed source for the commit check. Never deploy to production or to an org in `salesforce.protectedOrgUrls` / `salesforce.protectedOrgAliases`.
- Shared sandboxes: with `salesforce.deployScope: "changedOnly"` (default) the script deploys only the components the branch changes, merged with the latest environment branch, from a temporary project (`--manifest`). It refuses merge conflicts, deletes, and overwriting another developer's unmerged work in the org (no override). Never work around these with a manual `sf project deploy start --source-dir ...`.

## 7. Related Skills
- `sf-cli-org-operations`, `sf-devops-cicd-and-conflicts`, `sf-docs-apex-and-platform-apis` (Metadata API and CLI reference).
