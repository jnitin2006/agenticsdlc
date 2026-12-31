---
name: sf-data-model-configuration
description: Use when designing or modifying Salesforce Custom Objects, Fields, Relationships (Lookup vs Master-Detail), Record Types, Picklists, Global Value Sets, Validation Rules, and Formula Fields.
---

# Salesforce Data Model Configuration

## 1. Reuse & Check Existing Schema First
Before creating any object, field, or picklist:
- Search existing objects, fields, and **Global Value Sets** in the repo/org for semantic duplicates.
- Check naming consistency, data type, length, decimal precision, and existing help text/descriptions.

## 2. Object & Relationship Design
- **Lookup vs Master-Detail**:
  - Use **Master-Detail** only when child has no independent lifecycle, must inherit parent sharing, needs Roll-Up Summary fields, and never needs reparenting restrictions violated (respect max 2 M-D per child).
  - Use **Lookup** when independent sharing, optional relationship, or high parent skew risk exists.
- Always configure meaningful **Description** (for admins/devs) and **Inline Help Text** (for end users).
- Set appropriate **Data Classification / Compliance** tags (PII/Sensitivity) on fields storing personal, financial, or health data.
- Enable **External ID** / **Unique** where integrations require idempotent upsert or LDV query selectivity.
- Consider **Field History Tracking** carefully (20 fields default limit per object) and audit requirements.

## 3. Picklists, Record Types & Global Value Sets
- Use **Global Value Sets** when picklist values are shared across 2+ objects or fields.
- Use **Restricted Picklists** to prevent dirty API/integration values (note migration impact in brownfield orgs!).
- In `brownfield` orgs, **never change an existing picklist value's API Name** if integrations/Flows/Apex reference it — deactivate and add new if needed.

## 4. Validation Rules & Formula Fields
- Include a **bypass mechanism** in Validation Rules when appropriate (e.g., `NOT($Permission.Bypass_Validation_Rules)` — never hardcode Profile names or Usernames!).
- Check `ISNEW()` / `ISCHANGED()` guards so historical unrelated record updates don't unexpectedly fail.
- Write clear, actionable error messages telling the user *what* failed and *how* to fix it; attach to the specific field when possible.
- In Formulas, prefer `BLANKVALUE()` / `ISBLANK()` over deprecated `ISNULL()`, check null-safety on divisions, and watch compile-size limits (5,000 bytes / 15,000 compiled characters).

## 5. Field Metadata Rules That Commonly Break Deploys
- **Number / Currency / Percent**: `precision` (total digits) must be ≤ 18 and `scale` (decimal digits) ≤ `precision`.
- **TextArea**: never add `<length>` (it is fixed at 255). Long/Rich text areas and multi-select picklists need `<visibleLines>`.
- **Master-Detail**: never add `<required>`, `<deleteConstraint>` or `<lookupFilter>` (they are lookup-only). Set `<relationshipOrder>` (`0` for the first, `1` for the second). Maximum 2 per object.
- **Lookup**: set `<deleteConstraint>` (`SetNull`, `Restrict` or `Cascade`).
- **Roll-Up Summary** (`<type>Summary</type>`, parent side of a Master-Detail only): never add `<precision>`, `<scale>`, `<required>` or `<length>`. Write `<summaryForeignKey>` and `<summarizedField>` as `ChildObject__c.Field__c`. Leave out `<summarizedField>` for `count`.
- **Picklists**: a `<valueSet>` uses either `<valueSetName>` (Global Value Set) or `<valueSetDefinition>`, never both. Value names must be unique and must not start with a digit.
- **XML**: no comments before the root element of a `.field-meta.xml` file.
- Avoid reserved words as API names: Select, From, Where, Limit, Order, Group, User, External, View, Type, Date, Number.

**Required attributes per field type**
| Type | Must include |
|------|--------------|
| AutoNumber | `displayFormat` containing `{0}` (e.g. `INV-{0000}`) and `startingNumber` |
| Checkbox | `defaultValue` (`false` unless the story says otherwise) |
| Text | `length` (max 255) |
| LongTextArea / Html | `length` and `visibleLines` (typical 3 for long text, 25 for rich text) |
| MultiselectPicklist | `visibleLines` (typical 4) |
| Currency / Percent | `precision` and `scale` (typical 18/2 and 5/2) |
| Location | `scale` and `displayLocationInDecimal` |

**Picklist details**
- New picklists are restricted by default (`<restricted>true</restricted>`; max 1,000 values) unless the story needs open values.
- Reference a Global Value Set by its plain name (no suffix). Value labels may contain spaces.
- Dependent picklists: set `<controllingField>` and map values with `<valueSettings>`; keep both fields restricted.
- Which values each Record Type shows is set on the Record Type, not the field. Record Types on Opportunity, Lead, Case and Solution also need a Business Process.

## 6. Formula Fields & Validation Rules — Metadata Rules
**Formula fields**
- `<type>` is the **result** type (Text, Number, Currency, Date, Checkbox…), never `Formula`. Leave out `length` and `defaultValue`.
- Wrap formulas containing `&`, `<` or `>` in `<![CDATA[ ]]>`.
- `formulaTreatBlanksAs`: `BlankAsZero` for number results, `BlankAsBlank` for text and dates.
- Use `ISPICKVAL()` for picklists. `VALUE()` only on text, `DATEVALUE()` only on DateTime, `DAY()`/`MONTH()`/`YEAR()` only on Date. Do not wrap a Text field in `TEXT()`.
- `CASE()` always needs a final default value.
- Percent values are decimals in formulas (5% = `0.05`).

**Validation rules**
- Name: letters, numbers and single underscores; starts with a letter; no trailing underscore and no `__c`; max 40 characters.
- `errorMessage` max 255 characters. Put the formula in CDATA when it contains `&`, `<` or `>`.
- The formula describes the **bad** state (TRUE = error).
- When asked to "update a rule to X", replace its logic. When asked to "also check X", add it to the existing logic with `AND`/`OR`.

## 7. Custom Object Metadata Essentials
- Include `label`, `pluralLabel`, `nameField` (with `label` and `type`), `sharingModel`, `deploymentStatus` (`Deployed`) and `visibility`. Leave out `<fullName>`.
- Name field: `Text` for named records, `AutoNumber` for transactions (invoices, logs).
- A Master-Detail child's `sharingModel` must be `ControlledByParent`. For other objects, use the least-privilege OWD from the plan (see `sf-access-management`), not the platform's `ReadWrite` default.
- Always add a meaningful description. Junction objects: `Parent1_Parent2__c`.
- Turn on search, reports, activities and history only for objects users work with directly.

## 8. Companion Security & UI Reminder
Whenever you add a new Object or Field:
- [ ] Add FLS / Object permissions to the appropriate **Permission Set(s)** (never leave new fields invisible or over-expose via Profiles!)
- [ ] Update Lightning Record Page / Page Layout only if required by AC
- [ ] Consider existing records & migration/defaulting strategy in `brownfield` orgs

## 9. Related Skills
- `sf-metadata-and-tooling-api` — inspect live object and field metadata before changing it.
- `sf-metadata-deploy-retrieve` — deploy order and dry-run.
- `sf-docs-objects-and-fields` — official standard object and field reference.
- `sf-access-management` (permissions for new fields), `sf-ui-and-metadata-config` (layouts and pages).
- `sf-reports-dashboards-analytics`.
