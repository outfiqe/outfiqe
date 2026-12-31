---
name: admin-architecture
description: How to build and change code in apps/admin (Vite, TanStack Router) - which feature to copy, folder layout, routes, menu and permissions, record lists, brand workspace pages and tests. Load before adding or editing any staff page, logistics or hub page, CRM page or brand workspace page in apps/admin.
---

# Admin architecture

`apps/admin` holds two products in one app: the **staff pages** (Outfiqe staff, hub and delivery staff) and the **brand workspace** (brand owners and their staff, including the CRM). The rules are in `CLAUDE.md` ("Frontend", "Testing"). The folder table is in `apps/admin/README.md` ("Feature layout").

## Staff pages and workspace pages

Decide which one you are building first. They differ in every row.

|                           | Staff page                                                      | Brand workspace page                                                                |
| ------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Address                   | `/withdraw-requests` on the platform host                       | `/brand/returns` or `/crm/support` on the brand's own subdomain                     |
| Permission check          | `usePlatformPermissions().canUse(PLATFORM_MANAGE_PERMISSION.X)` | `useBrandWorkspaceAccess().can(BRAND_PERMISSION.X)`; CRM: `useCrmPermissions()`     |
| Who may open the page     | `PlatformSectionGuard`, from the menu key's permissions         | `<BrandPermissionGate permission={...}>` around the page                            |
| Menu                      | `PLATFORM_NAV_ITEMS` in `adminSidebarNavItems.ts`               | `BRAND_SUB_ITEMS` or `CRM_SUB_ITEMS`, plus a group in `brandWorkspaceNavSection.ts` |
| Page title                | `<h1>` as in `WithdrawRequestsPage`                             | `CrmPageHeader` with text from `BRAND_PAGE_COPY`                                    |
| Rows                      | `RecordList`, `RecordRow` from `@outfiqe/components`            | The brand rows and cards in `packages/components/src/brand-dashboard`               |
| Also exists in `apps/web` | No                                                              | Yes for `brand-*`: change both                                                      |

**What a role cannot read is hidden. What it can read but not do is shown disabled with the reason** (`Button disabledReason={...}`). The API enforces both.

## Copy from these features

Paths are under `apps/admin/src/features/`.

| Task                                                           | Copy                                                            |
| -------------------------------------------------------------- | --------------------------------------------------------------- |
| Staff queue: search, status chips with counts, approve, reject | `withdraw-requests`                                             |
| Staff list with a create form in a modal                       | `coupons` (`CreateCouponModal`, `schemas/couponForm.schema.ts`) |
| Short list the API returns in full                             | `components/LoadedRecordList.tsx` in `src/`                     |
| Brand list with one action                                     | `brand-returns`                                                 |
| Brand list with create, edit and remove                        | `brand-pickup-locations`                                        |
| Brand page with buttons some roles cannot use                  | `brand-products`                                                |
| CRM page                                                       | `crm/tickets`                                                   |
| Large feature with topics                                      | `crm`, `gamification`, `logistics`                              |
| Pages used while scanning at the hub                           | `logistics/hub-operations`                                      |

## Files

```
src/routes/_authenticated.<path>.tsx    required: path, validateSearch, component. Nothing else
src/features/<feature>/
  README.md           required
  api/                <feature>Api.ts, <feature>Schemas.ts
  components/         <Feature>Page.tsx, <Feature>ListSection.tsx, <Verb><Thing>Modal.tsx
  hooks/              one hook per file
  constants/          query keys, labels
  schemas/            <thing>Form.schema.ts
  utils/              pure helpers
  <topic>/            same folders again, for large features
```

`src/routeTree.gen.ts` is generated. Never edit it. `src/lib` holds app-wide helpers and `src/components` the shell, menu and skeletons.

## Naming

| Thing          | Pattern                                   | Example                                                   |
| -------------- | ----------------------------------------- | --------------------------------------------------------- |
| Route file     | dots for folders, `$` for a param         | `_authenticated.brand.orders.$groupId.tsx`                |
| Feature folder | kebab-case, `brand-` for workspace pages  | `withdraw-requests/`, `brand-returns/`                    |
| Page, section  | `<Feature>Page`, `<Feature>ListSection`   | `WithdrawRequestsPage`, `WithdrawRequestsListSection`     |
| API object     | `<feature>Api`                            | `withdrawRequestsApi`                                     |
| Read hook      | `useInfinite<Things>`, `use<Thing>Counts` | `useInfiniteWithdrawRequests`, `useWithdrawRequestCounts` |
| Write hook     | `use<Verb><Thing>`                        | `useConfirmBrandReturn`                                   |
| Query key      | `<THINGS>_QUERY_KEY`                      | `WITHDRAW_REQUESTS_QUERY_KEY`                             |

## Layers

Route → page → section → hook → api object → `apiClient`. The api object parses every answer with Zod. All query keys of one feature start with the same named key, so one invalidation refreshes the list and its counts. Features may import each other through `index.ts` or by direct path; most admin features have no `index.ts`.

## Recipe: a new staff page

1. Name the feature you copy and list the files you will add or change. Load `api-architecture` too if the endpoint does not exist yet.
2. Write the api object and schemas, hooks, section and page.
3. Add `src/routes/_authenticated.<path>.tsx`. Put filters in `validateSearch`.
4. Add the menu key to `packages/utils/src/platform-nav` and its permissions to `packages/utils/src/platform-access`, then the item to `PLATFORM_NAV_ITEMS`. The guard reads these.
5. Need a new manage permission? It starts in the API and needs a migration (see the `api-architecture` skill). Then add the same key to `src/lib/platformManagePermissions.ts`.
6. Add the page to the matching `*PageSkeletonSpecs.ts` in `src/components/page-skeletons`, with its `sourceFiles`. A test compares the skeleton's text with those files.
7. Handle loading, empty, no search result, error with retry, and "can read but not act".
8. Write a `*.integration.test.tsx` with `mswServer` and `renderWithRouter`. Test the permission case with `platformPermissionsMock`. Make sure `coverage.include` in `apps/admin/vitest.config.ts` covers the new files.
9. Write or update the feature README.

## Recipe: a new brand workspace page

1. Look for the same page in `apps/web/src/features/brand-dashboard`. Build the row or card once in `packages/components/src/brand-dashboard` and pass `brandPlatformComponents` from each app.
2. Permission keys: `BRAND_PERMISSION` must match the API catalogue. A new key needs an API change with a migration (see the `api-architecture` skill), and a label in the role builder (`brand-workspace/constants/brandStaff.constants.ts`).
3. Wrap the page in `BrandPermissionGate`. Use `getBlockedReason(...)` for each button.
4. Add the item to `BRAND_SUB_ITEMS` and its id to a group in `brandWorkspaceNavSection.ts`.
5. Use `getBrandActionErrorMessage` for errors, so permission errors read well.
6. Test with `src/testing/brandWorkspaceMock.ts` and `blockedControls.ts`.
7. Add the same page or change to `apps/web`, and update both READMEs.

## Patterns to copy

Longer examples are in [references/examples.md](references/examples.md): api object with search, hooks, the record list with actions, reject with a reason, permission gate, tests.

From `apps/admin/src/routes/_authenticated.withdraw-requests.tsx`:

```tsx
export const Route = createFileRoute("/_authenticated/withdraw-requests")({
  validateSearch: (search: Record<string, unknown>): { status?: string } => ({
    status: typeof search.status === "string" ? search.status : undefined,
  }),
  component: WithdrawRequestsPage,
});
```

- **Status filter** lives in the URL: `useSearchFilter("status", oneOfFilter(...))`.
- **Search text** does not: `useRecordSearch()` keeps it in the history state, because it can hold names, emails and phone numbers. Do not move it into the URL.

## Current standards and their older versions

New code uses the first column. Leave old code alone unless the task is to change it.

| Use                                                                            | Older version, do not copy                                                |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `RecordToolbar`, `RecordFilterChips`, `RecordList`, `RecordRow`, `StatusBadge` | A table, card list or badge made for one page                             |
| Counts from a `/counts` endpoint on the chips                                  | Counting the rows that happen to be loaded                                |
| A named query key in `constants/`                                              | A key typed inside a hook, or exported from a hook file                   |
| `useApiMutation` in its own hook file                                          | `useMutation`, or several mutations written inside a section              |
| `formatRupees` from `@outfiqe/components`, which prints `Rs. 100,000`          | `formatRs`, `formatCashAmount`, `formatPayAmount`, a local `formatRupees` |
| `ConfirmModal` and `TextPromptModal`                                           | `window.confirm`, `window.prompt`, a new dialog                           |
| `packages/components` for anything `apps/web` also shows                       | The same component or helper copied into both apps                        |

`WithdrawRequestsListSection` is the reference for the list itself. Its mutations are written inside the section: put yours in `hooks/`, as `brand-returns` does.

## Do not

- Do not add a sign-in form. People sign in on `apps/web`.
- Do not rely on a hidden button for security, or show a page the role cannot read.
- Do not read `state.user.role` to decide what staff may do. Use the permission hooks.
- Do not build a page that scrolls sideways at 360px. Hub staff and riders use phones.
- Do not edit a `brand-*` page here without checking `apps/web`.
- Do not add a `pendingComponent` to a route. Skeletons are chosen by address.
- Do not write "CRM" where brands read "Workspace", or "creator" where they read "muse".

## Before you finish

- [ ] The page is in the menu, has permissions, and has a skeleton entry.
- [ ] Someone who can only read sees the page with disabled actions and reasons.
- [ ] Every action refreshes both the list and its counts, and asks first when it cannot be undone.
- [ ] Search, filters, load more, empty and error all work together.
- [ ] A brand page matches its copy in `apps/web`.
- [ ] Tests, README and `coverage.include` are updated in the same change.
- [ ] You named the existing file each new file mirrors.
