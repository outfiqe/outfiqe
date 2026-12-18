# brand-earnings

## Purpose

Read-only view of what a brand's sales have earned: the summary figures and the per-sale history.

## Structure

- `api/`: schemas and client for `GET /brand-payouts/me/summary` and `GET /brand-payouts/me`.
- `hooks/useBrandEarnings.ts`: the summary query and the cursor-paginated history.
- `constants/brandEarnings.constants.ts`: summary tile labels, payout status wording and tones.
- `utils/brandEarnings.utils.ts`: the sale price, fee and earnings line.
- `components/BrandEarningsPage.tsx`: summary tiles and the sales history with Load more.

## Funnel

User-facing flow: Brand > Earnings shows total, pending, available and withdrawn figures, then each sale with its Outfiqe fee, what the brand earns and where the payout stands.

Technical flow: component -> hook -> `brandEarningsApi` -> API. Both endpoints require `earnings:view`.

## Non-obvious rationale

- Bank accounts and withdrawal requests are owner-only on the API and are deliberately not built here. The page says the brand owner handles them.

## Follow-ups

None.
