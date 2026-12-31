---
name: sf-apex-development
description: Use when writing, refactoring, or extending Salesforce Apex classes, triggers, trigger handlers, batch/queueable/schedulable async jobs, platform events, invocable actions, REST resources, or @AuraEnabled controllers.
---

# Salesforce Apex Development Standards

## 1. Before Writing Code
- Read the org's existing patterns first: layering (service/selector/domain), logging utility, trigger framework, test data factory.
- **Trigger framework**: in `brownfield` orgs, reuse the one already there (for example Trigger Actions Framework, fflib, or a custom handler base class); never add a second one. In `greenfield` projects, choose one and record it in the plan.
- Confirm every class and method you plan to call really exists (repo source, or `sf-docs-apex-and-platform-apis`). Never invent an Apex API.

## 2. Architecture & Layering
| Layer | Owns | Must not contain |
|-------|------|------------------|
| **Trigger** (one per sObject) | Routing events to the handler/framework | Logic, SOQL, DML |
| **Trigger Handler / Action** | Context routing, recursion control, bypass checks (Custom Permission / CMDT) | Inline SOQL/DML/HTTP |
| **Service** | Orchestration, transactions, savepoints, callouts; public entry point for controllers/Flows/integrations | Inline SOQL (use selectors) |
| **Selector** | All SOQL, `WITH USER_MODE` (or documented `SYSTEM_MODE`), returns typed lists/maps | Business decisions |
| **Domain** | Record defaults, validation, calculations on in-memory `List<SObject>` | SOQL, DML, callouts |
| **Controller** (`@AuraEnabled` / `@RestResource` / `@InvocableMethod`) | Input checks, calling the service, mapping safe DTOs | Business logic |

Keep classes focused (split at roughly 500 lines) and methods short (extract helpers past roughly 40 lines). Use constructor or method injection so classes can be unit-tested with stubs.

## 3. Naming
| Type | Pattern | Example |
|------|---------|---------|
| Service / Selector / Domain | `{SObject}Service` / `{SObject}Selector` / `{SObject}Domain` | `AccountService` |
| Batch / Queueable / Schedulable | `{Purpose}Batch` / `{Purpose}Queueable` / `{Purpose}Schedulable` | `ExternalSyncQueueable` |
| DTO / Wrapper / Utility | `{Purpose}DTO` / `{Purpose}Wrapper` / `{Purpose}Util` | `StringUtil` |
| Interface / Abstract / Exception | `I{Purpose}` / `Abstract{Purpose}` / `{Purpose}Exception` | `AccountServiceException` |
| REST resource / Trigger | `{SObject}RestResource` / `{SObject}Trigger` | `AccountTrigger` |
| Trigger Actions Framework action | `TA_{SObject}_{Action}` | `TA_Account_SetDefaults` |

Methods are `camelCase` verbs (`get`, `create`, `validate`, `is`, `has`). Lists are plural nouns (`accounts`), maps are `{value}By{key}` (`accountsById`), sets are `{noun}Ids`, constants are `UPPER_SNAKE_CASE`. No cryptic abbreviations (`acc`, `rec`). In `brownfield` orgs, follow the existing naming if it differs.

## 4. Bulkification & Governor Limits
- Assume every trigger, Flow invocable, and service receives **200+ records**. Public methods take collections; single-record versions call the bulk one.
- Collect IDs into `Set<Id>`, run **one** query into `Map<Id, SObject>`, work in memory, and do **one** DML per sObject type outside loops.
- Group children by parent with `Map<Id, List<SObject>>` built in one loop. Use `Set.contains()` rather than `List.contains()`.
- Use relationship subqueries to get parent and child rows in one query, and `AggregateResult` with `GROUP BY` for counts and totals.
- Only update records whose values actually changed (compare with `Trigger.oldMap`).
- Use `Database.insert/update(records, false, AccessLevel.USER_MODE)` when partial success is needed, and check every `Database.SaveResult`.
- Read Custom Metadata with `MyType__mdt.getAll()` / `getInstance()`, not SOQL.
- Cache data within one transaction in a lazily filled `private static Map`. Use Platform Cache only for rarely changed data, always with a TTL, and always handle a cache miss.
- Watch `Limits.getQueries()`, `Limits.getDmlStatements()`, `Limits.getCpuTime()`, and `Limits.getHeapSize()` in heavy transactions.

## 5. Asynchronous Apex
| Need | Use |
|------|-----|
| Standard async work, callouts, chaining, non-primitive state | **Queueable** (+ `Database.AllowsCallouts`). Add a chain-depth guard. Use `AsyncOptions` for a delay (up to 10 minutes) or duplicate-job protection. |
| Clean-up or retry after a Queueable | **`System.Finalizer`** (runs whether the job passed or failed) |
| Very large data sets | **Batch Apex** with `QueryLocator` (max 5 running at once; `Database.Stateful` only when needed). Consider `Database.Cursor` where it is available for higher throughput. |
| Recurring schedule | **Scheduled Flow** when it is simple; **Schedulable** only to start Batch/Queueable or for complex logic (100 scheduled job limit) |
| Run at a later time (> 10 minutes) | `System.scheduleBatch()` |
| Long-running callouts from UI | **Continuation** |
| Decoupled processing | **Platform Events** (see `sf-eventing-and-cdc`) |
| `@future` | **Do not use in new code.** It cannot chain, cannot be called from Batch, and only takes primitives. In `brownfield` orgs, leave existing `@future` methods alone unless the story changes them. |

## 6. Rules per Class Type
- **Selector**: `inherited sharing`; one per object or query area; shared field-list constant; filter parameters; always `WITH USER_MODE`.
- **Service / Domain / Batch / Queueable / Schedulable / Invocable / Controller**: `with sharing`.
- **DTO, Utility, Exception, Interface**: no sharing keyword needed. Utilities are `public static` with a `private` constructor and no SOQL/DML. Use `@JsonAccess` on inner DTOs that are serialized.
- **Invocable (`@InvocableMethod`)**: `public static`, takes `List<Request>`, returns `List<Response>` in the same order. Set `label` (and `callout=true` if it makes callouts). `@InvocableVariable` supports primitives, `Id`, `SObject` and `List<T>` only (no `Map`, `Set` or `Blob`). Return `isSuccess`, `errorMessage` and `errorType` in the response; throw only for failures the Flow cannot recover from (throwing goes to the Flow fault path).
- **REST resource (`@RestResource`)**: `global with sharing`; versioned URL (`/resource/v1/*`); return the right HTTP status per outcome (200, 201, 400, 404, 422, 500 — not 500 for everything); validate inputs and bind them in SOQL; page large results; keep the class thin and call a service.
- **`@AuraEnabled` controller**: `with sharing`; `WITH USER_MODE`; `cacheable=true` only for read-only methods; catch errors and rethrow `AuraHandledException` with a safe message.
- **Trigger Actions Framework**: one class per concern per context, registered in `Trigger_Action__mdt` (unregistered actions do not run); prefer comparing field values over static booleans for recursion control.

## 7. Security
- Default to `with sharing`. `without sharing` needs a written reason in the plan and a code comment, a Custom Permission check, and should live in a small helper class called from a `with sharing` entry point.
- Enforce CRUD/FLS with `WITH USER_MODE` and `AccessLevel.USER_MODE`. Use `SYSTEM_MODE` only with a written reason.
- When raising `apiVersion` to 67.0 or later, re-check queries and tests for access errors: Salesforce documents stricter default access checks from that version (confirm in the release notes with `sf-docs-apex-and-platform-apis`).
- Check dynamic field or operator names against an allow-list or `Schema` describe. Use bind variables for all user input.
- Use Named Credentials for every external secret. Never put PII in debug output, error messages or API responses.
- Full rules: `sf-secure-coding-apex`.

## 8. Error Handling & Null Safety
- Catch specific exceptions before `Exception`; wrap only code that can throw (DML, callouts, JSON parsing, casts).
- Never swallow an exception: log it with context, rethrow it, or recover. Keep the cause: `new MyException('message', cause)`.
- Create a custom exception per service area when it helps callers.
- Put guard clauses at the top of public methods (`return` early in private/handler code, `throw` in public APIs, `addError()` in validation).
- Return empty collections, never `null`. Use `?.`, `??`, and `String.isBlank()`. Do not call methods on `map.get(key)` unless the key is known to exist.
- Use `Database.setSavepoint()` / `Database.rollback(sp)` for multi-step DML (never hold a savepoint across callouts).

## 9. Constants, Metadata & Documentation
- Use enums or `private static final` constants instead of repeated literals; Custom Labels for user-facing text; Custom Metadata for thresholds, mappings and feature flags. No hardcoded Record IDs, URLs or emails.
- Create or update the matching `.cls-meta.xml` / `.trigger-meta.xml` with `apiVersion` from `sdlc.config.json`.
- Add ApexDoc to the class and every `public`/`global` method: short description, `@param`, `@return`, `@throws` (and `@example` when useful).

## 10. Hard Stops
If generated code would break any of these, stop and explain the problem before writing it:
- SOQL or DML inside a loop.
- A class without a sharing keyword (except DTO/utility/exception/interface types).
- Hardcoded Record IDs.
- A swallowed exception.
- Dynamic SOQL built from user input without bind variables.
- Java-style types instead of Apex `List`, `Set`, `Map`.
- A class or method you have not confirmed exists.
- `System.debug()` in main code paths (it costs CPU even when logging is off). Use the org's logging framework.
- A new `@future` method.

## 11. Check Before Handing Over
1. Scan the changed classes with Code Analyzer (`sf-code-analyzer-and-apexguru`) and fix High/Critical findings.
2. Write or update tests with `sf-apex-testing` and run them.
3. Dry-run the deploy through `scripts/Invoke-SFVerify.ps1` (never against a protected org).
4. Report the real results. If a check could not run, say so and why.

## 12. Related Skills
- `sf-apex-testing`, `sf-secure-coding-apex`, `sf-soql-sosl-performance`, `sf-eventing-and-cdc`, `sf-integration-development`, `sf-apex-debugging-and-logs`.
- `sf-docs-apex-and-platform-apis` — official Apex class and method reference.