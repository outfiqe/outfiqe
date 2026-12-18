# Platform Commission (admin)

## Purpose

The admin console page for configuring the brand-side settlement rules the `brand-payouts` API
module applies at checkout: the marginal take-rate bands and minimum fee per item, per-provider gateway fee estimates, and
time-boxed brand commission exemptions.

## Structure

- `components/PlatformCommissionPage.tsx` — composes the three sections below on one page.
- `components/CommissionTiersSection.tsx` — the commission band editor. Loads the current active
  rule's bands and minimum fee per item into an editable working copy (add/remove bands, each band
  is a percent rate only), explains in plain copy that each part of an item's price pays its band's
  rate, client-side validates the whole ladder (starts at Rs 0, contiguous, top band open-ended)
  and the minimum fee, and submits the whole set as one new versioned rule via
  `POST /commission-rules`. Beside the form, `FeePreview` shows the Outfiqe fee and what the brand
  keeps for a few sample item prices, live from the form values.
- `utils/feePreview.utils.ts` + `constants/feePreview.constants.ts` — `buildFeePreviewRows` turns
  the form rows into a rule and runs `computeMarginalPlatformFeePerUnit` from `@outfiqe/utils`, the
  same function the API charges with. It returns `null` while the form has a mistake, so the
  preview never shows a number the API would reject.
- `schemas/ladder.schema.ts` — per-row and whole-ladder validation, plus `validateMinimumFee`.
- `components/GatewayFeeRatesSection.tsx` — one small percent form per provider (eSewa, Khalti), each
  independently versioned via `POST /gateway-fee-rates`.
- `components/BrandExemptionsSection.tsx` — a brand-search autocomplete (`GET /brands?q=`, same pattern as
  `gamification`'s `BrandSponsorField`) plus start/end date and reason inputs to create an
  exemption, and a list with a Revoke action.
- `api/platformCommissionApi.ts` — `platformCommissionApi`, all calls against `/brand-payouts/*` (plus `searchBrands`
  against the shared `/brands` search endpoint).
- `api/platformCommissionSchemas.ts` — Zod response shapes.

## Funnel

**User-facing:** an admin opens Platform commission from the sidebar, edits the bands, minimum fee,
gateway rates and exemptions, checks the sample-price preview, and every save immediately reflects in the live checkout computation — the next
order placed uses the newly-active configuration.

**Technical:** `PlatformCommissionPage` → each section's own `useQuery`/`useMutation` against
`platformCommissionApi` → `apps/api/src/modules/brand-payouts` → Prisma. Saving the bands
replaces the whole active `PlatformCommissionRule` (and its tiers) as one new version; it does not
edit tiers individually, matching how the backend models the ladder as a single versioned set (see
that module's README for why).

## Non-obvious rationale

- The ladder editor client-side validates gap/overlap/floor/open-ended-top rules before submitting,
  purely for fast feedback — the backend's `createPlatformCommissionRuleSchema` is the actual source
  of truth and re-validates independently, so a bug in the client check can never let an invalid
  ladder through.
- The preview shares its formula with the API through `packages/utils`, so it cannot drift from
  what checkout charges. It is deliberately computed on the client from the unsaved form values,
  so an admin sees the effect of an edit before saving it.
- Old rules can contain flat-fee bands. They load with an empty rate, because new rules accept
  percent bands only; the admin must enter a rate for each before saving.
