# hero-slides

## Purpose

The rotating banner slides at the top of the web app's landing page, managed by the team in the admin app.

## Structure

- `hero-slide.routes.ts` — `/api/hero-slides`. Public: `GET /` (published slides, served from the Redis response cache). Admin (`platformGuards.catalogRead` / `catalogManage`): `GET /admin`, `POST /`, and `PATCH /:id`. Every write reloads the public cache straight away (`refreshCacheOnWrite`) and asks the web app to refresh its cached landing page (`revalidateWebCacheOnWrite`).
- `hero-slide.controller.ts` — reads validated input and sends the response.
- `hero-slide.cta-link.integration.test.ts` — which button links a slide may save.
- `hero-slide.service.ts` — `heroSlideService`: rejects a button link to a collection that does not exist or is not published, and a product that is not on sale; create, update, the admin list, and the public list.
- `hero-slide.repository.ts` — `heroSlideRepository`: Prisma queries, ordered by `sortOrder` then newest first.
- `hero-slide.utils.ts` — `toPublicHeroSlide`, which adds the responsive images and the products still on sale to each public slide.
- `hero-slide.schemas.ts`, `hero-slide.types.ts` — request validation and shapes.
- `hero-slide.responsive-image.integration.test.ts` — the slide image's responsive variants.
- `hero-slide.layout.integration.test.ts` — the focus point, phone photo, title colour, sponsored label and products.

## Funnel

**User-facing:** an admin adds a slide with an image, text and link, orders it, and publishes it. Visitors see the published slides rotate at the top of the landing page.

**Technical:** admin `hero-slides` feature → `hero-slide.routes.ts` → `hero-slide.controller.ts` → `heroSlideService` → `heroSlideRepository` → Postgres via Prisma. The web app reads `GET /api/hero-slides` on the server (`apps/web/src/features/landing/api/getHeroSlidesServer.ts`).

## Non-obvious rationale

- **Two caches are refreshed on every write.** The API's own Redis response cache is reloaded in place, and the web app's server-rendered landing page is told to revalidate. Without the second, a published slide would wait for the web cache to expire before anyone saw it.
- **One photo serves every screen.** `focusX` and `focusY` (0 to 100, a percentage of the photo) mark the spot that must stay visible when the banner is cropped wide on a computer and tall on a phone. `phoneImageUrl` is optional, for the rare photo that cannot be cropped both ways.
- **A product that stops being on sale disappears from the banner by itself.** The link in `hero_slide_products` stays, so it returns if the product goes back on sale. Prices can be up to five minutes old, like the product rails on the same page.
