---
name: sf-org-reuse-discovery
description: Use before proposing any implementation plan to check standard (out-of-the-box) Salesforce features first, then scan the Salesforce repository and connected org for reusable Apex classes, LWCs, Flows, Objects, Fields, Custom Metadata, Custom Labels, and Permission Sets.
---

# Salesforce Org & Repo Reuse Discovery

Core SDLC rule (constitution principle 2): **Standard first, then reuse, then new** — Standard (OOB) → Configure → Reuse/Extend existing → New code. Never propose creating a new Apex utility, field, label, Flow, LWC, or Permission Set until you prove that neither a standard Salesforce feature nor an existing asset meets the need.

## 1. Check Standard (Out-of-the-Box) Features First
Before scanning custom components, list the standard Salesforce capabilities that could meet each requirement:

| Need | Standard features to consider before custom work |
|------|---------------------------------------------------|
| Data storage | Standard objects and fields (Account, Contact, Opportunity, Case, Lead, Product, Quote, Task/Event) before new custom objects/fields |
| Approvals & routing | Approval Processes, Assignment Rules, Escalation Rules, Queues, Omni-Channel |
| Data quality | Required fields, Validation Rules, Duplicate and Matching Rules, Picklist dependencies |
| Automation | Record-Triggered / Scheduled Flows, Flow Orchestration, standard Flow actions (email, Chatter, approvals) |
| UI | Dynamic Forms and Actions, Lightning App Builder, standard Lightning components, Path, Related Lists, List Views, Quick Actions |
| Data access in LWC | Lightning Data Service, `lightning-record-*-form`, `uiRecordApi`/GraphQL before custom Apex |
| Sharing & access | OWD, Role Hierarchy, Sharing Rules, Teams (Account/Opportunity/Case), Permission Sets before Apex managed sharing |
| Analytics & notifications | Reports, Dashboards, Report Subscriptions, Email Alerts, Custom Notifications |
| Integration | Platform Events, Change Data Capture, Named/External Credentials, External Services, Salesforce Connect |

Rules:
- Only rely on features available in the org's edition and licenses. If a feature needs an extra license, an add-on or a change to org-wide settings, raise it as an open question instead of assuming it.
- When an org is connected, confirm with read-only checks (for example `sf sobject describe --sobject <Object> --target-org <alias>` or `EntityDefinition` / `FieldDefinition` queries) that the standard object or field exists and is in use.
- In brownfield orgs, if an existing custom solution already covers the need, reuse it; do not add a parallel standard feature. Record the possible move to standard as a follow-up.

## 2. Run Automated Repo Scan
Execute the reusable inventory script (PowerShell 7):
```powershell
pwsh -File scripts/Scan-SalesforceReuse.ps1 -OutputFormat json
```
If PowerShell is unavailable, search `salesforce.sourcePaths` across every metadata category (Apex, triggers, LWC, Aura, Flows, objects/fields, CMDT, labels, Permission Sets).

## 3. What to Inventory (Checklist)
| Category | Look For | Typical Reuse Opportunity |
|----------|----------|---------------------------|
| Apex Classes | `*Service`, `*Selector`, `*Domain`, `*Helper`, `*Util`, `*Handler`, `*Logger`, `*TestDataFactory` | Reuse method, add overload, or extend service layer |
| Apex Triggers | Triggers on impacted sObject(s) | Add handler method — **never add a second trigger** |
| LWCs / Aura | Shared modals, lookups, tables, spinners, toast/error utilities, LMS channels | Compose/extend existing component |
| Flows | Subflows, Autolaunched Flows, Invocable Apex actions, Record-Triggered Flows | Call existing Subflow or add decision branch |
| Data Model | Custom Objects, Fields, Global Value Sets, Record Types | Reuse existing fields/picklists before adding duplicates |
| Config / CMDT | Custom Metadata Types, Custom Settings, Custom Labels, Email Templates | Add CMDT record or reuse label instead of hardcoding |
| Security | Permission Sets, Permission Set Groups, Custom Permissions, Sharing Rules | Add permissions to matching feature Permission Set |
| Integration | Named Credentials, External Credentials, HTTP callout utilities | Reuse auth credential and retry/callout wrapper |

## 4. Optional Read-Only Org Check (When Connected)
When the `featurePullRequestTarget` environment (or the environment being promoted to) has an org (`salesforceOrgUrl` or `salesforceOrgAlias`) that you are logged in to (read-only queries only):
- Query Tooling API or `sf org list metadata` for metadata that may exist in the org but not yet in local source.
- Check `FlowDefinitionView` (active Flows), `ApexTrigger` (active triggers), and `EntityDefinition` / `FieldDefinition` on impacted objects.

## 5. Reuse Matrix Output Format
Include this table in every implementation plan:

| Requirement / Need | Standard Feature or Existing Asset | Decision (`Standard` / `Configure` / `Reuse` / `Extend` / `New`) | Justification (why not a higher level) |
|--------------------|------------------------------------|--------------------------------------------------------------------|-----------------------------------------|
| Example: Manager sign-off on discounts | Standard Approval Process on Opportunity | Standard | Meets AC1–AC2 with no code |
| Example: Send error alert | `ErrorLoggerService.log()` | Reuse | No standard feature logs Apex errors; existing service already logs via Platform Event |
| Example: Status check | None matching exact SLA | New | Entitlements need a Service Cloud license not in this org; no existing SLA helper |

## 6. Red Flags Requiring Escalation
- Custom code or a custom object/field proposed where a standard feature or standard field meets the need
- Duplicate trigger on the same object
- Two services doing similar queries/DML on the same object
- Creating a field whose meaning duplicates an existing field
- Hardcoding a string when a matching Custom Label exists

## 7. Related Skills
- The doc skills, to check what Salesforce already provides before building: `sf-docs-objects-and-fields` (standard objects and fields), `sf-docs-lwc-components` (base components), `sf-docs-aura-components`, `sf-docs-apex-and-platform-apis` (built-in Apex classes and APIs), `sf-docs-slds-design-system` (SLDS classes and styling hooks).
- `sf-metadata-and-tooling-api` (read-only org queries).
