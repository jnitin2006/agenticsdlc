---
name: sf-secure-coding-lwc-ui
description: Use when writing or auditing Lightning Web Components, Aura, or Visualforce UI code for XSS, DOM safety, Lightning Web Security (LWS) compliance, CSP, client-side data exposure, and server-side trust boundaries.
---

# Secure Coding Standards — LWC & Salesforce UI

## 1. Never Trust the Client
- Client-side validation, hidden buttons, disabled fields, and conditional rendering (`lwc:if`) are **UX only** — NEVER security boundaries.
- Enforce **100% of authentication, authorization, CRUD/FLS, sharing, and state validation** in Apex/Flow/Validation Rules server-side.

## 2. XSS & DOM Safety
- Rely on LWC's automatic HTML escaping (`{property}`).
- Avoid `lwc:dom="manual"` unless strictly required (e.g., trusted charting lib). Never inject untrusted text into `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write` — use `textContent` or safe DOM creation (`createElement` + `setAttribute`).
- Validate URLs bound to `href` or `src` attributes (allow only `https:`, `http:`, relative `/...`, `mailto:` — **block `javascript:` and `data:`**!).
- Use `lightning-formatted-rich-text` (which sanitizes markup) instead of raw HTML rendering when rich text is needed.

## 3. LWS / Locker & Third-Party Libraries
- Load approved third-party JS libraries only from **Static Resources** (never unpinned external CDN `<script>` tags).
- Avoid `eval()`, `new Function()`, and dynamic code execution.
- Verify library compatibility with **Lightning Web Security (LWS)** (preferred) and legacy Lightning Locker.

## 4. Browser Storage, Logging & PII Exposure
- **Never** store tokens, session IDs, API keys, credentials, or sensitive PII in `localStorage`, `sessionStorage`, cookies, URL query strings, or `window`.
- Remove all `console.log` / `console.debug` statements displaying record payloads, PII, or internal errors before PR.
- Keep `@AuraEnabled` DTOs minimal — do not send fields the UI never renders!

## 5. CSP & Cross-Origin Safety
- Use exact HTTPS origins in **Trusted URLs** / CORS (never wildcards).
- If using `window.postMessage`, ALWAYS validate `event.origin` against an explicit allow-list and never pass secrets with targetOrigin `'*'`.

## 6. LWC Security Review Checklist
**JavaScript — block these:**
- `eval`, `new Function`, `setTimeout`/`setInterval` with a string, `document.write`.
- Setting `innerHTML` / `outerHTML` / `insertAdjacentHTML` with data, or creating `<script>` elements.
- Adding values to `window` or `globalThis`, or changing built-in prototypes.
- `javascript:` URLs anywhere.
- Hidden versions of the above: bracket access (`window['ev' + 'al']`), unicode escapes, `Reflect` calls, or names built from strings.

**Templates:**
- `lwc:inner-html` only with content from a trusted, sanitized source.
- Bound `href`, `src` and `srcdoc` values are validated (section 2).
- Bound inline `style` values do not come from user input.
- Every `<iframe>` has a `sandbox` attribute.

**`*.js-meta.xml`:**
- `isExposed` and `<targets>` are no wider than the story needs (be careful with Experience Cloud targets).
- `@api` properties set from App Builder do not carry secrets or control security decisions.

**Apex used by the component:** `@AuraEnabled(cacheable=true)` only for reads; `with sharing` and `WITH USER_MODE`; no permission bypass.

Report findings by severity (Critical, High, Medium, Low) with file, line and fix. Never weaken a security rule to make a test or lint pass.

## 7. Related Skills
- `sf-code-analyzer-and-apexguru` — automated ESLint/LWC security scans.
- `sf-secure-coding-apex` (server side), `sf-security-audit-compliance` (pre-PR gate).
