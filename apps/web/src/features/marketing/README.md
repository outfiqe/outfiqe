# marketing

## Purpose

The evergreen, mostly-static pages that sit around the storefront: company pages (About, How it
works, Contact), audience landing pages (Become a creator, Sell on Outfiqe), support (Help centre,
Size guide), and the legal/policy set (privacy, terms, cookies, returns, shipping, creator terms,
seller terms, community guidelines). These pages exist for trust, for search discoverability, and
to answer the questions a shopper, creator or brand has before they commit.

## Structure

- `components/MarketingShell.tsx` — the page frame: `SiteHeader`, a centred `<main>` (`prose` or
  `wide` width), a `Breadcrumbs` trail, `SiteFooter`, `MobileTabBar`. Every marketing route renders
  its body inside this.
- `components/MarketingHero.tsx` — the eyebrow + `<h1>` + lede block, matching the `/apply` page's
  existing hero treatment.
- `components/MarketingSection.tsx` — an `<h2>` section wrapper.
- `components/FeatureGrid.tsx` — the `border-t-2 border-foreground` feature-card grid (2 or 3 up),
  the same pattern `/apply` already uses.
- `components/StepList.tsx` — a numbered `<ol>` for genuine sequences (the shopper/creator/brand
  "how it works" steps).
- `components/MarketingCta.tsx` — the bordered call-to-action block with a primary and optional
  secondary `Button asChild` link.
- `components/FaqAccordion.tsx` — a native `<details>/<summary>` list (accessible, no JS) that
  optionally emits `FAQPage` JSON-LD via `@/shared/seo`.
- `components/EarnActions.tsx` — the client-side CTAs on `/earn`: sign up when signed out; for a signed-in
  member "Share your first look" (opens the post composer) and "See your path to muse" (`/muse/apply`);
  nothing for work accounts. `constants/earnPage.constants.ts` holds the `/earn` steps, perks and FAQ.
- `components/LegalDocument.tsx` — the long-form legal wrapper: title, summary, last-reviewed date,
  a "working draft" banner while `status="draft"`, and prose typography via arbitrary-variant
  Tailwind selectors so legal pages don't each restyle `h2`/`ul`/`a`.
- `components/ExampleCallout.tsx` — the labelled "Example" block used to show a rule as a short story.
- `components/GlossaryList.tsx` and `constants/glossaryTerms.ts` — the terms on `/help/glossary`. Each term has an id, so any page can link to `/help/glossary#muse`.
- `constants/aboutPage.constants.ts` — the lists and cards on `/about` (who it's for, what makes it different, what each side gets, trust checks, the one-jacket story).
- `index.ts` — barrel.

The route files live under `app/` directly (`app/about/page.tsx`, `app/legal/privacy/page.tsx`,
etc.), not in a route group — `MarketingShell` already provides the shell, so a group layout would
add nothing.

## Funnel

**User-facing:** a visitor reaches these from the footer (every marketing and legal page is linked
there), from in-body links on other marketing pages, from the 404 page, or from search. The pages
cross-link heavily — How it works links to the creator and brand pages, the legal pages link to
each other and to the help centre — so a crawler and a reader can move between them.

**Technical:** each route file exports `metadata` (or `generateMetadata`) built with
`buildPageMetadata` from `@/shared/seo`, and renders `MarketingShell` + the shared components.
FAQ-bearing pages pass `withSchema` to `FaqAccordion`. The routes are registered in
`@/shared/seo/routes.ts` so they appear in `sitemap.ts`.

## Non-obvious rationale

- **`/about` follows docs.outfiqe.com, not the other way round.** The "Why Outfiqe" page in the
  `outfiqe/docs` repo is the source of truth for how Outfiqe describes itself. `/about` uses the
  same sections and wording, the same Sara (muse), Maya (shopper) and jacket example, and the same
  rule of not naming a country, city or payment provider. When that docs page changes, update
  `app/about/page.tsx` and `constants/aboutPage.constants.ts` to match.

- **Legal pages ship as drafts, not fabricated final copy.** Every legal page renders with
  `status="draft"` — a visible banner — and every fact that needs a confirmed company detail
  (registered entity, address, governing-law venue, retention periods, return window, fee tables)
  is marked inline as `[NEEDS INPUT: …]`. The structure, the operationally-verifiable facts (COD /
  eSewa / Khalti, zone-based delivery fees, cancel-before-shipment, the 7-day attribution window,
  verified-purchase reviews, hashed passwords, encrypted bank accounts), and the cross-linking are
  real; the parts a lawyer and the founders must sign off are flagged, not invented. Do not remove
  the draft banner or the `[NEEDS INPUT]` markers until the corresponding content is confirmed.
  While a page is a draft it also sets `noIndex: true` in its metadata and `isDraft: true` in
  `@/shared/seo/routes.ts`, so search engines don't index unfinished wording. Published pages
  (privacy, terms) are indexed as normal.
- **No change-of-mind returns.** The founders decided returns are only for damaged, faulty, wrong
  or missing items, reported within 7 days. The returns policy says so, and product pages say
  "Damaged or wrong item? Tell us within 7 days" (`product-detail`'s `ShippingInfo`) instead of a
  general returns promise.
- **FAQ uses `<details>`, not a design-system component.** There is no accordion primitive in
  `@outfiqe/design-system`, and a native `<details>` is the correct semantic element for a
  disclosure — accessible by default, works without JS, and pairs cleanly with `FAQPage` schema.
- **Contact has no form.** There is no contact-submission endpoint in the API. The page routes
  people to the right existing channel (help centre, apply, creator programme) and shows a direct
  email / social links only when `NEXT_PUBLIC_CONTACT_EMAIL` / `NEXT_PUBLIC_SOCIAL_URLS` are set.
- **`/for-brands` is a marketing page; `/apply` is the form.** `/apply` already existed as the
  application form with a short intro. `/for-brands` is the fuller pitch and links to `/apply` for
  the form itself, rather than duplicating or replacing it.

## Writing these pages

Each guide explains a word before using it, and follows the same order where it fits: what it is, who does what, how it works, a real example, common questions, and what to do next.

**Every fact must match the product.** Before changing a number or a step, check the code. No page states a commission rate, a brand fee or a delivery time, because those are still being set and vary by zone. Add them only once they are confirmed.

**Plain guides sit beside the legal policies.** `/help/shipping` and `/help/returns` explain the rules in everyday words and link to `/legal/shipping-policy` and `/legal/returns-policy`. The policies are drafts waiting for legal review, so a change to one should be checked against its guide.

**Don't name Khalti as a way to pay.** It is switched off by a feature flag by default, so these pages say "online". It can still be named as a refund account.
