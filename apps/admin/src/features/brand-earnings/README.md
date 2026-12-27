# brand-earnings

## Purpose

Read-only view of what a brand's sales have earned: the summary figures and the per-sale history.

## Structure

- `api/`: schemas and client for `GET /brand-payouts/me/summary` and `GET /brand-payouts/me`.
- `hooks/useBrandEarnings.ts`: the summary query and the cursor-paginated history.
- `components/BrandEarningsPage.tsx`: `BrandEarningsTiles` and a `BrandSaleRow` per sale (both from `@outfiqe/components`), with Load more.

## Funnel

User-facing flow: Brand > Earnings shows total, pending, available and withdrawn figures, then each sale with its Outfiqe fee, what the brand earns and where the payout stands. With `orders:view`, a sale opens its order.

Technical flow: component -> hook -> `brandEarningsApi` -> API. Both endpoints require `earnings:view`.

## Non-obvious rationale

- Bank accounts and withdrawal requests are owner-only on the API and are deliberately not built here. The page says the brand owner handles them.

## Follow-ups

None.
