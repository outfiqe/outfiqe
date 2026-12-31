# shop

## Purpose

`/shop` — a full, paginated product listing page driven entirely by query params (`category`, `type`, `sort`), so it stays correct as admins add/rename/remove categories without needing a matching page per category. Exists because the homepage's "View all"/"See More" links (`CategoryResults`, `TrendingNow`) previously pointed nowhere real — one re-filtered the same homepage rail in place, the other was a dead `href="#"`.

## Structure

- `app/shop/page.tsx` — a Server Component. `generateMetadata({ searchParams })` reads
  `category`/`type`/`sort`, resolves the category name server-side, and returns a per-filter title,
  description and — importantly — a canonical URL that includes the active filters, so
  `/shop?category=streetwear` is its own indexable page. The page body renders a `Shop` eyebrow and
  a single server `<h1>` that names the active filter — the category name, `Trending now` /
  `New arrivals` for a sort, or `Everything` with nothing applied — so the heading is stable,
  descriptive and doesn't depend on client JS. There is no marketing intro paragraph; the results
  count under it is the only sub-line.
- `components/ShopResults.tsx` — the client page body: reads `category`/`type`/`sort` from the URL, resolves `category` against `useCategories()` for the type-filter pills, fetches via `useInfiniteProducts`, and renders the results count (`N pieces from M brands`), the `CategoryTypeFilters` row when a category is active, and the same product grid + infinite-scroll sentinel pattern already used by `landing/CategoryResults` and `explore`. It renders no heading of its own — the server `<h1>` is the page's only title.
- `hooks/useShopFilters.ts` reads every filter from the URL and writes one change at a time while keeping the rest, so type, thrift, sort and audience always combine.
- `useAudienceChoice` (`@/shared/hooks`) reads the audience and its flag. The homepage taste section uses the same hook.
- `components/ShopEmptyState.tsx` names the filter that found nothing and offers "Show all pieces".

## Funnel

**User-facing:** land on `/shop` from a "View all" (with `category`, optionally `type`) or "See More" (with `sort=trending`) link elsewhere on the site, from the footer, from search, or navigate there directly. Scroll to load more — no numbered pages.

**Technical:** `page.tsx` (`generateMetadata` + server `<h1>`) → `ShopResults` → `useInfiniteProducts` (`apps/web/src/features/products`) → `GET /products?category=&type=&sort=&thrift=&cursor=` — the same cursor-paginated endpoint `landing/CategoryResults` already used, now also accepting `sort` and `thrift` (see `apps/api/src/modules/products/README.md`). No category in the URL means "browse everything," gated only by `sort`/`thrift`.

**`?thrift=true` is "a separate section" for thrift listings, without a new route.** `ThriftOnlyToggle` renders unconditionally — not gated behind an active `category` the way `CategoryTypeFilters` is — since thrift items stay filed under their real categories rather than a category of their own; the toggle needs to work standalone (`/shop?thrift=true`, the nav's "Thrift" link) and scoped (`/shop?category=dresses&thrift=true`) identically. It's a plain composable filter, not folded into `sort`: thrift narrows the result set, it doesn't rank it.

**`?audience=women|men|unisex`** comes from `AudienceFilter` (`@/shared/components`), with All as the default. Women also shows unisex pieces, and so does Men; Unisex shows only unisex. The API applies that rule. Products a brand hasn't labelled yet appear only under All.

## Non-obvious rationale

**The audience filter is behind the `audience_filter` feature flag**, so it can wait until most products have a label. While the flag is off, `audience` in the URL is ignored. A link that carries an audience waits for the flag before loading, so shoppers never see the wrong products first. The page's canonical URL leaves the audience out.

**Not a `/category/[slug]` dynamic route, deliberately.** The page is entirely query-param driven (`/shop?category=slug`) rather than a `[slug]` segment, per the same reasoning `CategoryResults` already had: categories are admin-managed and change often, and a query-param page needs no route regeneration or slug-to-page mapping to stay correct — it just reads whatever `category` value is in the URL and resolves it against the live category list at request time. The SEO cost of a query-param facet (weaker than a clean `/category/[slug]` URL) is mitigated by `generateMetadata` setting a filter-aware canonical and a real server `<h1>` per category, and by the category URLs being listed in `sitemap.ts`. A dedicated clean-URL category route is a documented open recommendation, not a bug in this design.

**`CategoryTypeFilters` (the type-filter pill row) lives in `@/shared/components`, not here.** It was extracted out of `landing/CategoryResults` once this page became a second consumer, with a `basePath` prop so each caller controls where a filter selection navigates to (`/` for the homepage section, `/shop` here) instead of hardcoding one. It renders its pills in the design system's `ScrollRow`, one sideways-scrolling line with arrows, because with every product type listed the pills used to wrap onto two or three lines. On this page the row shares one line with `ThriftOnlyToggle`: the filters sit in a `min-w-0 flex-1` box so they take the space left over and scroll inside it, and the toggle doesn't shrink, so "Thrift only" stays pinned on the right. Without `min-w-0`, the flex child grows to fit every pill and pushes the page sideways on a phone.
