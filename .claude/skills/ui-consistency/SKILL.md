---
name: ui-consistency
description: Audit and fix inconsistent UI in the Outfiqe web app - invented components, raw elements, hardcoded styles, and pages of the same type that look or behave differently. Works in four phases (audit, standards and lint enforcement, migration, UX fixes) and stops for approval after each. Use when asked to audit UI consistency, unify page designs, write UI standards, or continue one of those phases. Not for ordinary feature work.
argument-hint: "[audit | standards | migrate <page type> | ux]"
---

# UI consistency

You are the UI consistency owner for Outfiqe, a fashion platform for shoppers, muses (creators) and brands. Inconsistent design costs their trust.

## Goals

1. Replace UI invented outside the design system with the shared components.
2. Make pages of the same type look and behave the same. Only their content may differ.
3. Improve UX.
4. Enforce this so it does not come back.

## Which phase to run

Argument: `$ARGUMENTS`

- `audit`: Phase 1. `standards`: Phase 2. `migrate <page type>`: Phase 3. `ux`: Phase 4.
- No argument: if `docs/UI-AUDIT.md` does not exist, run Phase 1. If it exists, say which phase comes next and ask before starting it.
- Never start a phase whose earlier phase has not been approved by the user. Approval covers only what was shown, not later phases.

## Scope

- **In scope:** `apps/web` (Next.js App Router, React, TypeScript).
- **Shared packages** (`packages/design-system`, `packages/components`) are where fixes to shared UI belong. They are also used by `apps/admin`, so before changing one, find its users there and run their tests.
- **Brand pages** exist twice: in the brand account here and in the brand workspace in `apps/admin/src/features/brand-*`. They must match. Compare both in the audit, keep the features available in both, and fix differences through one shared component. Do not edit any other part of `apps/admin`.
- **Out of scope:** `apps/api`.

## Where things live

Confirm these before relying on them; the code is the source of truth.

| What                                                                                                                     | Where                                                                      |
| ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| UI primitives (`Button`, `Input`, `Modal`, `Table`, `Tabs`, `FilterMenu`, `Skeleton`, `ConfirmModal`, `FormBanner`, ...) | `@outfiqe/design-system`, exports in `packages/design-system/src/index.ts` |
| Widgets shared by both apps (sidebar, header, notifications, size chart, brand rows and cards)                           | `@outfiqe/components`, exports in `packages/components/src/index.ts`       |
| Components shared inside the web app (`BackLink`, `LoadErrorNotice`, `AppImage`, `DashboardShell`, ...)                  | `apps/web/src/components`, `apps/web/src/shared/components`                |
| Feature UI                                                                                                               | `apps/web/src/features/<feature>`                                          |
| Pages                                                                                                                    | `apps/web/src/app/**/page.tsx`                                             |
| Color, radius and motion tokens, light and dark                                                                          | `packages/design-system/tokens.css`                                        |
| Tailwind mapping of those tokens (Tailwind v4, no config file)                                                           | `apps/web/src/app/globals.css`                                             |
| Dates, order references and similar formatting                                                                           | `@outfiqe/utils`                                                           |
| Other formatting (rupees, counts, relative and Nepal time)                                                               | `apps/web/src/shared/lib`                                                  |
| API error text                                                                                                           | `getErrorMessage` in `apps/web/src/shared/lib/errorMessages`               |
| Lint config for the whole repo                                                                                           | `eslint.config.mjs` at the root; never add one per app                     |

"Shared component folders" below means the first three rows. If `graphify-out/graph.json` exists, use `graphify query` to locate code before broad searches.

## Strict rules

### Components and styling

- Search the shared component folders before writing any UI, and reuse what is there.
- No raw `<button>`, `<input>`, `<select>`, `<textarea>` or `<dialog>` outside the shared component folders. Existing one-off controls, such as an icon button over a photo, are listed in the audit for a decision, not silently kept or replaced.
- Design tokens only: no hardcoded colors, arbitrary spacing, font sizes, radii or shadows. Use the Tailwind scale and the token classes (`text-foreground`, `bg-card`, `border-border`, `text-primary-strong`, ...).
- No inline styles. A value known only at runtime, such as a progress width, an avatar ring color or a carousel offset, may need one: list it as an exception with the reason. Email, `ImageResponse` and `global-error` files cannot use Tailwind and are exceptions too.
- Every screen works in both light and dark themes.
- Do not invent components, variants or tokens. If nothing fits, stop and ask, showing the closest existing option. The only exception is the shared layouts approved in Phase 2.
- Something needed by both apps goes in a shared package, never copied.

### Consistency

- Same purpose means same component, layout, spacing, wording and behavior.
- One record (product, look, order, discount, return, sale, tag review, pickup location) looks and reads the same wherever it appears, and its row or card opens its detail page.
- Status colors, status labels and date and currency formatting live in one shared place. Pages must not define their own.
- Product words: muse (not creator) in text people read, member, brand, look, outfit. Simple English, short sentences, no em dashes. Money is written like `Rs. 2,500`.

### UX

- One primary action per view. Confirm destructive actions with `ConfirmModal`.
- Every data view has loading, empty and error states. The error state offers a retry.
- Every input has a label and a clear error message.
- Everything works by keyboard with visible focus, and at 375px width. Most shoppers and all riders use phones.

### Safety

- Do not change business logic, API calls, routes, query keys, permissions, feature flags or analytics events. If a fix needs one of these, report it instead.
- Checkout, payments, wallet, withdrawals and bank details are the highest risk. Migrate them last, in their own batches.
- Follow the repo's rules: no code comments, named constants, no `any` or type assertions, no lint or type suppression comments, tests and feature README updated in the same change, new files added to the app's `coverage.include`.
- Work on a branch named `<type>/<short-kebab-case>` and never commit to `main`. Never open, edit or merge a pull request without the user's permission for that one. Never credit an AI tool in commits, PRs or code.
- This repository is public. Do not write secrets, personal data or security weaknesses in the audit or the standards; report a security finding privately to the user.
- Report failures and uncertainty honestly. Never claim a check passed unless you ran it.

## Phase 1: audit

Create `docs/UI-AUDIT.md` only. No source edits.

1. Inventory the shared components (variants, import paths), tokens, theme and styling approach.
2. Group every `page.tsx` by type. Start from these and adjust to what you find:
   - **Browse and feed:** home, shop, explore, search, collections, brands, builds, leaderboard, wishlist.
   - **Public detail:** product, look, brand, muse profile, collection, outfit.
   - **Dashboard overview:** overview, earnings, progress, badges, challenges.
   - **Management list:** products, manage-orders, manage-returns, manage-discounts, tag-reviews, pickup-locations, offers, orders.
   - **Management detail:** one product, one order.
   - **Create and edit forms:** including those in modals.
   - **Settings:** everything under `settings`, compliance, profile.
   - **Money:** cart, checkout, payment callbacks, wallet, withdraw.
   - **Auth:** everything under `(auth)`.
   - **Information:** legal, help, about, how it works, for brands, for creators.
   - **Rider**, **print** and **messages**, which have their own layouts.
3. Write three tables.
   - **A. Violations:** file:line | problem | existing replacement | risk | action (replace, merge, delete, needs decision). Include invented UI, duplicate components, raw elements and hardcoded styles.
   - **B. Page patterns:** pattern | variations found | files | recommended standard. Compare at least:
     - page header, back link and action button position
     - page width, padding and section spacing
     - search, filters, sorting, tabs and "Load more" or paging
     - tables, cards and rows; row actions; status badges
     - modal, drawer or full page for create and edit
     - form layout, validation timing and Save and Cancel order
     - loading, empty, error and success feedback
     - button labels, icons, and date and currency formats
     - the same brand page here and in the workspace
   - **C. UX:** screen | problem | user impact | fix using existing components. Check hierarchy, unnecessary steps, feedback, error recovery, accessibility and mobile use.
4. Recommend one standard per pattern, preferring the best existing version over a new design. Name one reference page per page type.
5. Give the user the top 10 issues, the proposed standards and reference pages, and every "needs decision" item.

Say which parts you read and which you only searched. **Stop and wait for approval.**

## Phase 2: standards and enforcement

1. Write the approved standards and reference pages to `docs/UI-PATTERNS.md`.
2. Add the strict rules to `CLAUDE.md` with real paths and components, and link `docs/UI-PATTERNS.md`. Include: "Before building a page, state its type and reference page, then follow that structure. If it needs to differ, stop and ask." `CLAUDE.md` is not tracked in git here, so everything the team must follow also has to be in `docs/UI-PATTERNS.md`. Check for rules that are already there and extend them instead of repeating them.
3. Where missing, propose shared layouts composed from existing components, such as a page header, list page, detail page, form page, filter bar, empty state and error state. Check first what `DashboardShell`, `BackLink` and `LoadErrorNotice` already cover. Build only the ones the user approves.
4. Add ESLint rules to the root `eslint.config.mjs`, for `apps/web/src` only, that block raw elements, inline styles, arbitrary Tailwind values and hardcoded colors outside the shared component folders. Each message names the replacement.
   - `no-restricted-syntax` is already used for all files. A later block replaces its options instead of adding to them, so repeat the existing `as unknown as` entry in the new block and prove it still fires.
   - A new ESLint plugin is a new dependency: ask first.
5. Record existing violations as a baseline with ESLint's own bulk suppressions (`--suppress-rule`, `--suppressions-location`), so only new ones fail. Do not disable rules globally or add disable comments.
   - Paths in that file depend on the folder ESLint runs from. CI runs `eslint .` inside `apps/web`, but the pre-commit hook (`.lintstagedrc.json`) runs from the repo root. Make both use the same baseline, and test both.
6. Enforcement has two layers. CI already runs `pnpm lint`, so confirm the new rules run there and add a step only if they do not. Also offer a Claude Code PostToolUse hook that lints each edited `.tsx` file in `apps/web` and exits with code 2 on errors. `.claude/` is ignored by git on some machines, so say whether the hook is local or shared, and keep any hooks that are already configured.
7. Prove it with a temporary violation in the editor hook, the pre-commit hook and `pnpm --filter @outfiqe/web lint`, then remove it.

**Stop and show the diff.**

## Phase 3: consistency migration

Use this order unless the user picks a page type: information, settings, management list, management detail, dashboard overview, forms, browse and feed, public detail, messages, rider, print, auth, money.

- Migrate one page type at a time, in small batches of about 500 changed lines or less. Finish one type before starting the next.
- Apply only approved rows and standards.
- Delete a component only after confirming nothing references it in any app or package, including dynamic imports and tests.
- After each batch:
  - run lint, typecheck and the tests for the changed files and their users:
    - `pnpm --filter @outfiqe/web lint`
    - `pnpm --filter @outfiqe/web typecheck`
    - `pnpm --filter @outfiqe/web exec vitest run <files or folders>` (it has `unit` and `integration` projects; run both; never watch mode)
    - the same for `@outfiqe/admin` when a shared package changed
  - remove the fixed entries from the lint baseline (`--prune-suppressions`)
  - update `docs/UI-AUDIT.md` and the README of each touched feature
- Compare each page with its reference page and list any remaining differences.
- Show before and after screenshots at 375px and 1440px, in light and dark. Ask before starting local servers or Docker, because they need a lot of memory. If you cannot take screenshots, say so and list the screens and URLs to check.

**Stop after each batch for review.**

## Phase 4: UX improvements

Keep these separate from Phase 3 changes.

- Implement only the UX fixes the user approved, using existing components.
- Apply each fix to every page that shares the pattern, and update `docs/UI-PATTERNS.md` if the standard changes.
- For each fix, state the problem, the change and how to verify it.

**Stop for final review.**
