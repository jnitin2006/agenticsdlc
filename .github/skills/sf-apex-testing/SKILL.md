---
name: sf-apex-testing
description: Use when writing or updating Salesforce Apex unit tests, test data factories, HTTP callout mocks, StubProvider unit mocks, bulk tests, and permission-based System.runAs tests.
---

# Salesforce Apex Testing Standards

## 1. Core Quality Targets
- Minimum coverage target: read `salesforce.minimumCodeCoverage` in `sdlc.config.json` (default **≥ 85%**, well above Salesforce's 75% deploy floor).
- Coverage is a byproduct of behavior testing — **every test must contain meaningful `Assert.*` statements** (prefer `System.Assert` class over legacy `System.assertEquals`).
- **Never** use `@IsTest(SeeAllData=true)` unless testing a platform feature that strictly requires it (document why).
- Use `@TestSetup` to create shared baseline test data once per test class to stay fast and under governor limits.

## 2. Mandatory Test Scenarios Matrix
For each feature/story, include:
1. **Positive path**: expected inputs produce exact expected DB/return state.
2. **Negative / validation path**: invalid inputs, missing required fields, or business rule failures throw/surface expected errors without corrupting data.
3. **Bulk test (251+ records)**: more than one 200-record trigger batch, so it proves the trigger/service/invocable is bulkified and stays within governor limits across batches.
4. **Edge cases**: nulls, empty lists, boundary values, duplicate records, inactive references.
5. **Security / Persona test (`System.runAs`)**: verify least-privilege user WITH the required Permission Set succeeds AND restricted user WITHOUT permission is denied / stripped cleanly.
6. **Async test**: wrap `Queueable`, `Batch`, `Platform Event` (`Test.getEventBus().deliver()`) inside `Test.startTest()` / `Test.stopTest()` and assert side effects.

## 3. Mocking External Dependencies
- **HTTP Callouts**: implement `HttpCalloutMock` (or `MultiStaticResourceCalloutMock`) covering `200`, `4xx`, `5xx`, and timeout/exception responses.
- **Unit Isolation**: use `System.StubProvider` or dependency-injected interfaces for mocking Selector/Service layers in fast pure unit tests.
- **Email / Messaging**: verify `Limits.getEmailInvocations()` inside `Test.startTest()`/`Test.stopTest()`.

## 4. Test Naming & Hygiene
- Name tests clearly: `<methodOrScenario>_<condition>_<expectedOutcome>` (e.g., `calculateDiscount_vipAccount_appliesTwentyPercent`).
- Reuse the project's existing **Test Data Factory**; never duplicate bulky inline SObject setup across dozens of test classes.
- Reset test state properly; assert both record values AND absence of unintended side effects.
- Every `Test.startTest()` gets its own matching `Test.stopTest()`.

## 5. Writing Good Tests
- **One behaviour per test method.** Test null input and empty input in separate methods.
- `@TestSetup` calls the Test Data Factory. If the project has no factory, create one (`TestDataFactory`) rather than inline setup. Re-query `@TestSetup` records inside each test; changes in one test do not carry into another.
- Assert exact values with a message: `Assert.areEqual(expected, actual, 'why it matters')`.
- Use only the `Assert` class methods that exist: `areEqual`, `areNotEqual`, `isTrue`, `isFalse`, `isNull`, `isNotNull`, `fail`, `isInstanceOfType`, `isNotInstanceOfType`. (There is no `Assert.areSame`.)
- Expected-exception pattern: call the code in `try`, put `Assert.fail('Expected X')` straight after it, and `catch` the **specific** exception type and assert its message.
- Do not name a variable `trigger` (reserved word).
- Use named constants instead of magic numbers; keep test classes under about 500 lines and test methods under about 30 lines.

## 6. What to Test per Component Type
| Component | Must test | Watch out for |
|-----------|-----------|---------------|
| Trigger / handler | Insert, update, delete paths; 251+ records | Recursion; only changed records updated |
| Service | Positive, negative, bulk, `runAs` | Mock selectors/callouts via injected interfaces |
| Selector | Returned fields and filters; `runAs` without access | `WITH USER_MODE` errors for restricted users |
| Batch | `start`/`execute`/`finish` in `Test.startTest()`/`stopTest()` | Only **one** `execute()` runs in a test, so set batch size ≥ test record count; chaining another batch from `finish()` fails in tests — guard it with `Test.isRunningTest()` or test it separately |
| Queueable | Side effects after `Test.stopTest()` | Only the first job in a chain runs; set callout mocks **before** `Test.startTest()` |
| Schedulable | Call `execute(null)` directly; query `CronTrigger` after `System.schedule` | Cron expression validity |
| Platform Event / CDC | `Test.getEventBus().deliver()`; `Test.enableChangeDataCapture()` for CDC | Assert subscriber side effects |
| Invocable | Bulk list in, same-order list out; error response fields | Flow fault path when it throws |
| REST resource | Set `RestContext.request`/`response`; assert status code and body | Each error status code |
| Callout | `HttpCalloutMock` for 200, 4xx, 5xx, exception | "Uncommitted work pending": do DML before `Test.startTest()` and the callout after it |

## 7. Coverage Tiers
- 75%: Salesforce deploy minimum (never the target).
- `salesforce.minimumCodeCoverage` (default 85%): this project's minimum for every changed class.
- 90%+ recommended; 100% for critical paths such as money, security and data deletion.

## 8. Anti-Patterns to Avoid
- Tests with no assertions, or that only assert `!= null`.
- Hardcoded Record IDs or reliance on org data (`SeeAllData=true`).
- `try/catch` blocks that hide a failure, or catch generic `Exception`, instead of asserting the expected exception.
- Lowering assertions or deleting tests to make a run pass.
- Weakening security (removing `WITH USER_MODE`, adding `without sharing`) to make a test pass. Give the test user the right Permission Set instead.

## 9. Test-Fix Loop
1. Run only the affected test classes first (`sf apex run test --class-names <Test> --result-format human --code-coverage --target-org <alias>`; never a protected org).
2. Read each failure: decide if the **test** or the **code** is wrong. Fix the real cause.
   - Access errors after raising `apiVersion` (67.0+ has stricter default access checks): run as a user with the right Permission Set via `System.runAs`.
3. Re-run until green, then check coverage against `salesforce.minimumCodeCoverage`.
4. Stop after 3 failed attempts on the same error and report it to the developer instead of guessing.
5. Report: tests run, passed/failed, coverage per class, root cause of any failure, and the next step.

## 10. Related Skills
- `sf-apex-development` — the code under test and its patterns.
- `sf-access-management` — Permission Sets for `runAs` users.
- `sf-cli-org-operations` — running tests safely from the CLI.
- `sf-docs-apex-and-platform-apis` — official `Test`, `Assert` and mock interface reference.
