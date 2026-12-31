# landing

## Purpose

The sections of the public homepage (`/`): the hero carousel, the taste picker and its results, trending, on sale, creator looks, new arrivals and the brand callout. The collections section comes from `collections`. How the sections are put together on the page is in `app/(home)/README.md`.

## Structure

- `components/Hero.tsx` — loads the hero slides set in the admin (`getHeroSlidesServer`). With no slides it leaves only the space the floating navbar needs.
- `components/HeroCarousel.tsx` — the slideshow. With more than one slide it advances every 7 seconds on screens wider than a phone, but only when the visitor doesn't prefer reduced motion (`useReducedMotion`); it waits while the mouse is over it and stops when keyboard focus moves into it. Visitors change slides by swiping or dragging.
- `components/HeroCarouselControls.tsx` — the slide counter, previous and next, and Pause/Play (WCAG 2.2.2 "Pause, Stop, Hide"). It is hidden until a keyboard reaches it, because it distracted from the photo; screen readers can always use it. Phones have no Pause button because nothing moves by itself there.
- `components/HeroSlideView.tsx` — one slide: photo, tag, title, description and button.
- `components/HeroPhoto.tsx` — the photo, cropped around the focus point chosen in the admin, or the separate phone photo when there is one.
- `components/HeroSlideTitle.tsx` — a slide title. Only the first slide is the page `h1`, so the homepage keeps a single top-level heading; the others are `h2`. Short titles get the largest size (`isStatementTitle` in `@outfiqe/utils`).
- `constants/heroLayout.ts` — the banner height: 16:5 on a computer (460 to 680px), 4:5 on a phone. The loading skeleton uses the same value so nothing jumps.
- `hooks/useHeroAutoplay.ts` — starts or holds the carousel's autoplay plugin and keeps "is it playing" in step with the plugin's `autoplay:play` / `autoplay:stop` events, so the button label stays right when the slideshow stops on its own.
- `components/TasteCategories.tsx` — the taste picker: the visitor's chosen categories, with `CustomizeTasteModal` to pick and reorder them. When the `audience_filter` flag is on, the All / Women / Men / Unisex choice (`AudienceHangTags`) sits to the right of the title (under it on a phone). It combines with the category and type, and picking another taste keeps it. Creator looks are never filtered, because a person is not labelled by gender.
- `components/AudienceHangTags.tsx` — the All / Women / Men / Unisex choice, drawn as clothing tags on a rail to match the footer. The picked tag drops lower and turns teal. It uses the same choices as the Shop page's `AudienceFilter`, which stays a plain pill because it sits in a row of filters.
- `components/CustomizeTasteModal.tsx` — choose which categories show and drag them into order.
- `components/CategoryResults.tsx` — the first ten products (two rows on a computer) for the picked category and product type. "View all" opens the shop with the same choice; the page does not load more on scroll, so the sections below stay reachable. When the `audience_filter` flag is on, the products also follow the All / Women / Men / Unisex choice made in `TasteCategories`.
- `components/TasteResultsEmptyState.tsx` — says which choice found nothing and offers the whole category again.
- `components/TrendingNow.tsx`, `components/SaleRail.tsx`, `components/NewArrivals.tsx` — product rails (server components) over `ProductRail`.
- `components/CreatorLooks.tsx`, `components/LookCard.tsx` — featured creator looks.
- `components/ProductRail.tsx` — a titled, horizontally scrolling row of `ProductCard`s with a "see more" link. The link only shows when the rail has products. An empty section shows just its "check back soon" message, because a "View all" next to nothing makes the page look broken. `CreatorLooks` ("Explore more") and `CategoryResults` ("View all", once the results have loaded and found something) follow the same rule. These section links use `SECTION_VIEW_ALL_LINK_CLASS_NAME` / `EXPANDED_TAP_AREA_CLASS_NAME` from `shared/lib/tapTarget.ts`: the visible link is 20px tall, so an absolutely positioned `::after` enlarges the tap area to at least 44px without changing the header's layout (WCAG 2.2 target size).
- `components/ProductCard.tsx` — one product tile with its save (heart) button. When the `audience_filter` flag is on it also shows a Women, Men or Unisex label (`ProductAudienceBadge`). Also used by `collections` and other product grids, through `products`' `toExploreProduct`.
- `components/BrandCallout.tsx` — the static "list your brand" band at the bottom.
- `constants/tasteLayout.ts` — the taste tile size, shared with the loading skeleton, and how many results show.
- `context/CategorySelectionContext.tsx` — the picked taste categories and audience, shared by `TasteCategories` and `CategoryResults`.
- `utils/resolveTasteCategories.ts` — `resolveDisplayCategories` and `resolveActiveCategorySlug`, used on the server and in the browser so both pick the same categories.
- `utils/scrollToTasteResults.ts` — scrolls the results into view after a pick.
- `utils/tasteFilterQuery.ts` — the query string for a category, type and audience, used by the homepage and by "View all".
- `utils/guestHomeRequest.ts` — `shouldServeGuestHome`, the check `proxy.ts` uses to send a visit
  to `/` with nothing to personalise (no session or taste cookie, no query string) to the cached
  homepage. Why that copy exists is in `app/(home)/README.md`.
- `constants/guestHome.ts` — `HOME_PATH` and `GUEST_HOME_PATH`, the path the proxy rewrites to.
- `api/getHeroSlidesServer.ts`, `api/heroSlideSchemas.ts` — the hero slides fetch.
- `index.ts` — what the home route's slots import.

## Funnel

**User-facing:** a visitor opens `/`, flips through the hero, picks a taste and sees matching pieces below, then scrolls past trending, sale, collections, creator looks and new arrivals.

**Technical:** each `app/(home)/@<slot>/page.tsx` renders one section here. The rails fetch on the server through `products`' server fetchers (`getTrendingProductsServer`, `getSaleProductsServer`, `getNewArrivalsServer`, `getFeaturedCreatorLooksServer`); the taste slot prefetches into React Query and hydrates `TasteCategories` and `CategoryResults` (see `app/(home)/README.md`).

## Non-obvious rationale

**`SaleRail` renders nothing when nothing is on sale, unlike the other rails, which show an empty state.** An empty promotional section works against its own purpose, so the sale rail simply isn't there until a product has an active discount. The API returns an empty list for an empty sale pool for the same reason (`apps/api/src/modules/products`).

**The hero sits under the navbar and slides under the taste section.** On the homepage `SiteHeader` gets `isOverHero`, which makes the navbar a see-through box fixed over the photo instead of taking its own space. The banner fades into the page colour, and `HERO_PULLS_NEXT_SECTION_UP_CLASS` lifts the taste section onto that fade, so both fit on the first screen. The admin preview (`apps/admin/src/features/hero-slides`) copies these proportions; change both together.
