---
name: web-architecture
description: How to build and change code in apps/web (Next.js App Router) - which feature to copy, folder layout, pages, server and client data loading, forms, brand pages, SEO and tests. Load before adding or editing any page, feature, component or hook in apps/web.
---

# Web architecture

`apps/web` is the public site and the signed-in area for shoppers, muses, brand accounts and riders. The rules are in `CLAUDE.md` ("Frontend", "Testing"). The folder table is in `apps/web/README.md` ("Feature layout"). For a UI consistency audit use the `ui-consistency` skill instead.

## Copy from these features

| Task                                                    | Copy                                                                                                    |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Signed-in page with a list and a form                   | `features/addresses` and `app/(dashboard)/settings/addresses`                                           |
| Signed-in list that loads in pages                      | `features/orders` (`useInfiniteOrders`, `OrdersListBody`) and `app/orders/page.tsx`                     |
| Dashboard page with its first page loaded on the server | `app/(dashboard)/manage-returns/page.tsx` and `features/brand-dashboard/returns`                        |
| Public page that search engines read                    | `app/collections/page.tsx` and `features/collections`                                                   |
| Cached server fetch                                     | `features/collections/api/getCollectionsServer.ts`                                                      |
| Apply, wait, see the result                             | `features/muse-application`                                                                             |
| Large feature with topics                               | `features/brand-dashboard`, `features/creator-dashboard`                                                |
| Brand page that also exists in the workspace            | `features/brand-dashboard/returns` with `BrandReturnRow` from `packages/components/src/brand-dashboard` |
| English and Nepali text                                 | `features/outfit-build` and `src/i18n/README.md`                                                        |

## Files

```
src/app/<path>/
  page.tsx            required: checks the session, loads first data, composes the feature
  loading.tsx         a skeleton with the same shape as the page
src/features/<feature>/
  README.md           required
  api/                <feature>Api.ts, <feature>Schemas.ts, get<Thing>Server.ts
  components/         one PascalCase component per file
  hooks/              one hook per file
  constants/          labels, limits, query keys
  schemas/            form schemas
  utils/              pure helpers
  types/ context/ testing/   only where needed
  index.ts            what other features and pages use
  <topic>/            same folders again, for large features
```

`src/shared` holds code used by several features. `src/components` holds the site header, footer and dashboard shell.

## Naming

| Thing           | Pattern                              | Example                                      |
| --------------- | ------------------------------------ | -------------------------------------------- |
| Feature folder  | kebab-case                           | `muse-application/`                          |
| Component       | PascalCase, says what it shows       | `AddressFormModal.tsx`, `OrdersListBody.tsx` |
| API object      | `<thing>Api`                         | `addressApi`                                 |
| Read hook       | `use<Things>`, `useInfinite<Things>` | `useAddresses`, `useInfiniteOrders`          |
| Write hook      | `use<Verb><Thing>`                   | `useCreateAddress`                           |
| Query key       | `<THING>_QUERY_KEY`                  | `BRAND_RETURNS_QUERY_KEY`                    |
| Server fetcher  | `get<Thing>Server`                   | `getHomepageCollectionsServer`               |
| Response schema | `<thing>Schema` + `z.infer`          | `savedAddressSchema`, `Address`              |
| Form schema     | `<thing>FormSchema`                  | `addressFormSchema`, `AddressFormInput`      |

## Layers

- **Page:** a thin server component. It checks access, may load first data, and renders feature components. No feature logic.
- **Component → hook → api object → `apiClient`.** A component never calls `apiClient`. A hook never builds a URL.
- **Api object:** calls `apiClient` and parses the answer with Zod.
- **Server code:** uses `serverApiRequest` from `src/shared/lib/serverApiClient.ts` in a file that starts with `import "server-only"`. Cache only what is the same for everyone (`revalidateSeconds` with a tag from `SERVER_CACHE_TAGS`). It refuses to cache a request that carries a session.
- **Imports between features:** the feature's `index.ts` or a direct path both work. Never import another feature's private component to restyle it: move it to `src/shared` or a package.

### Who can open the page

| Page                                       | Check                                                                                               |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Dashboard page for any signed-in account   | `await requireAuthedSession("<path>")`                                                              |
| Dashboard page for shoppers, muses, brands | `await requireDashboardSession("<path>")`, then a role check with `redirect(...)`                   |
| Shopper content outside the dashboard      | `useAuth()`: wait for `isAuthResolved`, ask a guest to sign in, `NotAShopperNotice` for other roles |

These checks are for the reader's comfort. The API enforces access.

## Recipe: a new page

1. Name the feature and page you copy and list the files you will add or change. Check `packages/components` and `packages/design-system` for every piece of UI.
2. Write the response schema and api object, then the hooks, then the components.
3. Add `page.tsx`, and `loading.tsx` for a dashboard page.
4. **Menu:** dashboard pages go in `src/components/useDashboardNav.ts`, for each account type that needs them.
5. **Per-request pages:** add the first part of the path to `DYNAMIC_POLICY_PATH_PREFIXES` in `src/proxy.ts`, so the page gets the matching security policy.
6. **Public pages:** `buildPageMetadata` from `@/shared/seo`, one `h1`, and an entry in `src/shared/seo/routes.ts` for a static page or `sitemapSources.ts` for pages made from data. Signed-in pages set only a `title`: the dashboard layout already blocks indexing.
7. Pages with `SiteFooter` put `MAIN_KEEPS_FOOTER_BELOW_FOLD_CLASS_NAME` on `<main>`.
8. Handle loading, empty, error with retry, guest, and wrong role.
9. Write a `*.integration.test.tsx` for the main component with `mswServer`, and unit tests for utils. Make sure `coverage.include` in `apps/web/vitest.config.ts` covers the new files.
10. Write or update the feature README.
11. A brand page also exists in `apps/admin`: load the `admin-architecture` skill and change both.

## Patterns to copy

Longer examples are in [references/examples.md](references/examples.md): api object, hooks, form in a modal, server prefetch, cached fetcher, list states, test setup.

From `apps/web/src/features/addresses/hooks/useCreateAddress.ts`:

```ts
export const useCreateAddress = () =>
  useApiMutation<Address, ApiClientError, AddressFormInput>({
    mutationFn: (input) => addressApi.create(input),
    invalidateKeys: [ADDRESSES_QUERY_KEY],
  });
```

From `apps/web/src/features/orders/hooks/useInfiniteOrders.ts`:

```ts
const { isShopper } = useAuth();
return useInfiniteCursorPage(["orders"], (cursor) => ordersApi.list(cursor), isShopper);
```

Copy the shape, but give the key a name (see the next table).

## Current standards and their older versions

New code uses the first column. Leave old code alone unless the task is to change it.

| Use                                                                           | Older version, do not copy                                                       |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| A named query key in `constants/`                                             | `["orders"]` typed inside a hook                                                 |
| `useApiMutation` from `@outfiqe/hooks`                                        | `useMutation` with its own invalidation and toast                                |
| `useInfiniteCursorPage` from `@outfiqe/hooks`                                 | `useInfiniteQuery` by hand                                                       |
| `LoadErrorNotice` with `onRetry`                                              | A sentence that tells people to refresh                                          |
| `Button` from the design system                                               | A raw `<button>` with its own classes, as in the "Load more" of `OrdersListBody` |
| `formatRupees` (`src/shared/lib/formatRupees.ts`), which prints `Rs. 100,000` | Typing `Rs` by hand, another formatter, or lakh commas                           |
| Colour classes from the tokens (`text-foreground`, `border-border`)           | Fixed colours                                                                    |

## Do not

- Do not use `fetch` in a component or hook. Use `apiClient` in the browser and `serverApiRequest` on the server.
- Do not let a form submit natively. Handle the submit in React. A form that really posts, like the eSewa redirect, sets an `action`.
- Do not edit the inline script in `nativeFormSubmitGuard.ts` without updating its hash in `contentSecurityPolicy.ts`.
- Do not put personal data in a URL or in analytics. Wrap private details with `PRIVATE_ANALYTICS_CLASS_NAME`.
- Do not write "creator" in text people read. The word is "muse".
- Do not design a new row, card or empty state for a record that already has one.
- Do not filter Muse Looks by audience. The Women / Men / Unisex choice is for products only.
- Do not add a second mobile layout by hiding a copy: one component must work from 360px up, in light and dark.

## Before you finish

- [ ] The page file is thin, and every state is handled.
- [ ] It works by keyboard, at 360px, in light and dark.
- [ ] New UI came from the design system or `packages/components`, or was approved.
- [ ] Public page: metadata, heading order and sitemap. Signed-in page: session check and menu entry.
- [ ] Tests, README and `coverage.include` are updated in the same change.
- [ ] A brand page matches its copy in the workspace.
- [ ] You named the existing file each new file mirrors.
