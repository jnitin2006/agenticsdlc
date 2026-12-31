---
name: sf-slds2-and-design-systems
description: Use when building or styling UI with the Salesforce Lightning Design System (SLDS / SLDS 2) in LWC, Aura, Experience Cloud or React UI bundles - choosing base components vs SLDS blueprints, utility classes, global/component styling hooks, SLDS 1 to SLDS 2 (Cosmos) migration, dark mode and density, and running SLDS Linter.
---

# SLDS & SLDS 2 Design System

Use SLDS so custom UI looks and behaves like standard Salesforce, works with themes (including SLDS 2 / Cosmos and dark mode), and stays accessible. Check facts with `sf-docs-slds-design-system` before using a class, hook, or token you are not sure exists.

## 1. Choose the Right Level (Standard First)
Try these in order, matching constitution principle 2:
1. **Standard page and Dynamic Forms/Actions** — no custom UI at all (`sf-ui-and-metadata-config`).
2. **Base components** (`lightning-button`, `lightning-card`, `lightning-datatable`, `lightning-record-form`, `lightning-layout`) — they already implement SLDS, accessibility and theming.
3. **Base component variants** (`variant="brand"`, `"destructive"`, `"label-hidden"`) and design variations.
4. **SLDS utility classes** for spacing, alignment, grid and text (`slds-m-around_small`, `slds-p-horizontal_medium`, `slds-grid`, `slds-text-heading_medium`).
5. **SLDS component blueprints** (plain HTML with `slds-*` classes) — only when no base component fits.
6. **Styling hooks** (section 3), and only then a small amount of custom CSS.

## 2. Hard Rules
- Never override SLDS classes directly (for example `.slds-button_brand { background: purple; }`). Salesforce does not support it and it breaks on upgrades.
- Never reach into the internal (shadow DOM) markup of `lightning-*` base components. Use their attributes, variants, or supported styling hooks.
- No hardcoded hex colors, pixel font sizes, or `!important` when an SLDS class or global hook exists.
- No inline `style="..."` for theming. Keep CSS in the component's own `.css` file, scoped to `:host` or the component's own elements.
- No global CSS leaks from static resources or third-party libraries into the page.
- Use the SLDS icon set through `lightning-icon` / `lightning-button-icon`, not copied SVG files.

## 3. Styling Hooks (CSS Custom Properties)
| Hook type | Prefix | Use |
|-----------|--------|-----|
| **Global** | `--slds-g-*` (colors, spacing, radius, fonts, shadows) | Preferred. Works with SLDS 2 themes and dark mode. Example: `color: var(--slds-g-color-on-surface-2);` |
| **Component** | `--slds-c-*` (for example `--slds-c-button-brand-color-background`) | **SLDS 1 only** as of Summer '25. Salesforce says SLDS 2 does not support them yet, and they can look wrong when the org turns on the Cosmos theme. Fine to keep in existing SLDS 1 components (section 4). In new code use only if the org stays on SLDS 1, and note it as a risk in the plan. |
| **Legacy design tokens** | `--lwc-*`, Aura `t(...)` tokens | Do not add new uses. Move existing ones to `--slds-g-*` equivalents when you touch the file. |

Set hooks on `:host` (or a component class), always with a fallback value:
```css
:host {
  --my-card-gap: var(--slds-g-spacing-4, 1rem);
}
.summary {
  color: var(--slds-g-color-on-surface-2, #444);
}
```
Known limits (per the LWC Developer Guide): styling hooks do not apply to form elements (`lightning-input-*`, `lightning-textarea`, `lightning-radio-group`, `lightning-checkbox-group`), links, `lightning-helptext` tooltips, or toasts from `lightning/platformShowToastEvent` (use `lightning/toast` if custom toast styling is needed).

## 4. Existing Components Built on SLDS 1
Many older LWC, Aura and Visualforce components (and some orgs) still use **SLDS 1**. That is normal and supported. Do not treat it as a bug.

**How to tell which version a component uses:**
| Sign in the code | Version |
|------------------|---------|
| `--slds-c-*` component hooks, `--lwc-*` tokens, Aura `t(...)` / `token(...)` design tokens | SLDS 1 |
| Only `--slds-g-*` global hooks (with fallbacks), no `slds-*` overrides | Works with SLDS 2 (and SLDS 1) |
| Hardcoded colors/sizes or overrides of `slds-*` classes | Unsupported in both; fix it if the story changes that part, otherwise list it as a follow-up |

Also ask (or check in Setup → Themes and Branding) whether the org uses an SLDS 1 theme or the SLDS 2 **Cosmos** theme. If you cannot confirm it, list it as an open question.

**Rules for SLDS 1 components:**
- When the story only changes an SLDS 1 component, keep its existing style approach so the component stays consistent. Do not mix SLDS 1 and SLDS 2 patterns in one component.
- Look up SLDS 1 classes, blueprints and component hooks on the SLDS 1 site (`sf-docs-slds-design-system`), not the SLDS 2 site.
- New components use `--slds-g-*` global hooks with fallback values, which work under both versions.
- Migrate an SLDS 1 component to SLDS 2 only when the story or the approved plan asks for it (section 5). Otherwise list it as a follow-up.
- If the org plans to turn on Cosmos, flag every touched component that uses `--slds-c-*` hooks: Salesforce says these do not work in SLDS 2 yet.

## 5. SLDS 1 → SLDS 2 Migration
1. **Inventory** custom CSS: hardcoded colors, `--lwc-*` tokens, `--slds-c-*` hooks, overrides of `slds-*` classes, fixed heights/widths.
2. **Run SLDS Linter** (section 7) and fix findings, starting with the auto-fixable ones.
3. Replace hardcoded values and legacy tokens with `--slds-g-*` global hooks.
4. Decide what to do with `--slds-c-*` hooks: keep the org on SLDS 1 for now, or replace them with base component variants/global hooks.
5. **Check visually** with the Cosmos theme in a sandbox: contrast, dark mode, border radius, density (Comfy vs Compact), elevation and focus rings.
6. In `brownfield` orgs, migrate only components the story touches. List the rest as a follow-up; do not restyle the whole org in one story.

## 6. Where SLDS Applies
| Surface | Notes |
|---------|-------|
| **LWC in Lightning Experience** | SLDS is loaded by the page. Use classes and hooks directly. |
| **Aura** | SLDS is loaded. Prefer moving to LWC when touched (`sf-aura-visualforce-legacy`). |
| **Experience Cloud (LWR)** | Theme and branding sets drive `--dxp-*` hooks; SLDS may need to be enabled for the site. See `sf-experience-cloud-config`. |
| **Visualforce** | Use `<apex:slds />` (no static-resource copy of SLDS). |
| **React UI bundles / off-platform** | Install SLDS from the official npm package; same rules on hooks and overrides. See `sf-ui-bundles-and-custom-apps`. |
| **Mobile** | Check layout on phone form factor; see `sf-mobile-and-offline-development`. |

## 7. SLDS Linter (Validation Tool)
Salesforce's **SLDS Linter** checks LWC HTML/CSS, Aura CMP/CSS and React JSX/TSX against SLDS 2 rules and can auto-fix many findings. It needs Node.js 22.13+ (or 24+).
```powershell
npx @salesforce-ux/slds-linter@latest lint force-app/main/default/lwc     # show findings
npx @salesforce-ux/slds-linter@latest lint force-app/main/default/lwc --fix   # apply safe fixes (review the diff)
npx @salesforce-ux/slds-linter@latest report force-app/main/default/lwc -o <git-ignored-folder>   # SARIF report for the VS Code SARIF Viewer
```
Do not run `slds-linter emit` as part of a story: it writes `eslint.config.mjs` into the repo. The linter checks **SLDS 2** rules, so on SLDS 1 components it reports migration work, not bugs. Use `--fix` on SLDS 1 components only when their migration is approved (section 4). Run the linter only on folders changed by the story in `brownfield` repos. If it is not installed or cannot run, report the check as **SKIPPED (reason)**, never as passed. Confirm current flags with `--help`.

## 8. Checklist
- [ ] Base components or utility classes used before custom markup and CSS
- [ ] No overrides of `slds-*` classes and no shadow DOM targeting
- [ ] Colors, spacing and radius come from `--slds-g-*` hooks, with fallbacks
- [ ] SLDS version of each touched component identified (SLDS 1 or SLDS 2); SLDS 1 components kept consistent unless migration is approved
- [ ] Any `--slds-c-*` hook is flagged as SLDS 1 only in the plan
- [ ] Contrast meets WCAG 2.1 AA (4.5:1 normal text, 3:1 large text and UI parts); checked in light and dark/Cosmos themes
- [ ] Layout works on desktop, tablet and phone (`lightning-layout` / `slds-grid`)
- [ ] SLDS Linter run on changed folders (or marked SKIPPED with reason)

## 9. Related Skills
- `sf-docs-slds-design-system` — official SLDS 1 and SLDS 2 links (classes, hooks, icons, linter).
- `sf-lwc-development`, `sf-docs-lwc-components` — building and checking LWCs and base components.
- `sf-lwc-accessibility-and-rtl` — WCAG, keyboard and right-to-left layout.
- `sf-secure-coding-lwc-ui` — safe DOM and CSP when loading CSS or static resources.
- `sf-experience-cloud-config`, `sf-cms-and-content-delivery` — site themes and branding.
- `sf-aura-visualforce-legacy`, `sf-lwc-typescript-and-modernization` — moving old UI to LWC.
- `sf-ui-bundles-and-custom-apps`.
