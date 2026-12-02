# Brand Payouts

## Purpose

The brand-side settlement ledger — the mirror of `commissions`' `CreatorCommission` ledger, but
for a brand's cut of a sale instead of a creator's. Owns the platform take-rate ladder
(`PlatformCommissionRule` + `PlatformCommissionTier`), the per-transaction gateway fee estimate
(`GatewayFeeRate`), time-boxed brand exemptions (`BrandCommissionExemption`), and the per-order-item
payable snapshot (`BrandPayout`) that a brand's withdrawable balance is summed from (see the
`withdraw` module).

## Structure

- `brand-payout.routes.ts` — `GET /me/summary`, `GET /me` (brand member); `GET /commission-rules`,
  `GET /gateway-fee-rates`, `GET /exemptions` are admin reads (`requirePlatformAccess` +
  `requirePlatformNavItem("platform-commission")`); `POST /commission-rules`, `POST
/gateway-fee-rates`, `POST /exemptions`, `PATCH /exemptions/:id/revoke` additionally need
  `platform:commissions:manage` (`requirePlatformRole`, see `platform-access/README.md` and
  `commissions/README.md`).
- `brand-payout.controller.ts` — resolves the caller's brand via `requireBrandId`, reads validated
  input, calls the service.
- `brand-payout.service.ts` — summary/ledger listing for a brand; creates a new active commission
  rule (percent input converted to basis points per tier), gateway fee rate versions, and brand
  exemptions.
- `brand-payout.repository.ts` — Prisma queries: rule + tier CRUD, gateway fee rate CRUD, exemption
  CRUD and the batched `findActiveExemptBrandIds` lookup, the checkout-time `createPending`, the
  lifecycle-sweep queries (`findApprovableIds`/`findVoidableFor*Ids`, `approve`, `void`), the
  cancel-transaction `voidForOrder`, the return-transaction `voidUnwithdrawnForOrder` /
  `countWithdrawnForOrder`, the balance aggregation (`sumByStatusForBrand`), and the withdraw
  claim helpers (`listAvailableForBrand`, `markAvailableAsWithdrawn`).
  The wallet summary (`getSummary`) adds the brand's Build commission (rows with
  `recipientBrandId`, see `../commissions/README.md`) into pending, available and withdrawn, and
  also reports it on its own as `buildCommissionEarnings`.
- `brand-payout.lifecycle.ts` — `runBrandPayoutLifecycleSweep`, this module's own
  `PENDING → AVAILABLE`/`VOIDED` sweep, wired into `apps/api/src/jobs/scheduled-jobs.ts` as a
  sibling `brand-payout-lifecycle` job entry running on the same `COMMISSION_SWEEP_INTERVAL_MS`
  cadence as `commissions`' sweep (not a shared function — each module owns its own lifecycle
  logic, per this repo's module-boundary convention — just the same schedule).
- `brand-payout.schemas.ts` — Zod validation, including the whole-ladder contiguity check on
  `createPlatformCommissionRuleSchema` (see Non-obvious rationale).
- `brand-payout.types.ts` — DB-shaped and view types, including `BrandPayoutView.platformFundedDiscountApplied`
  (the coupon trust-signal flag — see Non-obvious rationale).
- `brand-payout.utils.ts` — `computeTieredPlatformFee` (single-band-match lookup + the FLAT/PERCENT
  fee math), `computeGatewayFee` (COD always `0`), view mappers. Basis-point conversions use the
  shared `BASIS_POINTS_PER_PERCENT` (`#constants/money.constants.js`), also used by `discounts`.

Shares `settleIds` (the per-id try/settle/log loop both this module's and `commissions`' sweep
need) with `commissions` via `#lib/lifecycle-sweep.utils.js`.

## Funnel

**User-facing:** a brand sees their payout summary/ledger inside the brand wallet screen
(`withdraw` + `brand-bank-accounts` features). An admin configures the commission ladder, gateway
fee estimates, and brand exemptions from the admin console's Platform commission page
(`apps/admin/src/features/platform-commission`).

**Technical:** at checkout (`order.service.ts`'s `checkoutOnce`), for every distinct brand in the
cart the service looks up whether that brand has an active exemption
(`findActiveExemptBrandIds`, batched once per checkout, not once per line item). For every order
item it then computes `platformFee` via `computeTieredPlatformFee` against the active rule's tiers
(or `0` if the brand is exempt) and `gatewayFee` via `computeGatewayFee` against the active
`GatewayFeeRate` for the order's payment method (or `0` unconditionally for `COD`), and creates one
`BrandPayout` row — for every line item, regardless of creator attribution, unlike commissions
which only exist for attributed sales. `orderService.cancel`'s transaction voids `PENDING` payouts
the same way it already voids `PENDING` commissions. `runBrandPayoutLifecycleSweep`
(`brand-payout.lifecycle.ts`) runs the `PENDING → AVAILABLE`/`VOIDED` sweep on the same interval
`commissions`' sweep already uses.

## Non-obvious rationale

- **Tiers are single-band-match, not marginal/cumulative brackets** — an item priced inside a given
  band pays that band's flat amount or percent of the _whole_ price, not a blended rate across
  bands (an income-tax-style marginal ladder). Matches the pre-existing `CommissionTier` model this
  module's ladder is modeled after, and was explicitly confirmed against a real example (a Rs 1500
  item in a "5%, 1000–2000" band pays flat Rs 75, not a blend with the 0–1000 band).
- **`gatewayFee` is recorded on every `BrandPayout` row but never subtracted from `netAmount`** —
  a brand's payout is always `grossAmount − platformFee`, identical whether the order was paid by
  COD or through a wallet. The gateway's cut is a cost the platform itself absorbs out of its own
  commission, not a pass-through onto the brand; `gatewayFee` stays on the row purely so it's
  visible for platform-margin reporting (see `financial-rollup`). This applies the same way to an
  exempt brand: with `platformFee` zeroed, an exempt brand nets the full `grossAmount` regardless
  of payment method too.
- **`BrandPayout.gatewayFee` only covers the item amount, so it understates the real gateway cost.**
  The gateway charges its rate on everything the shopper paid (items, delivery fee and any other
  order charges), and keeps it even if the order is cancelled later. The margin report
  (`financial-rollup`) therefore does not sum this column. It works the gateway cost out of the
  paid order total and `Order.gatewayFeeRateBasisPoints`, the rate checkout read from
  `GatewayFeeRate` and stored on the order so a later rate change never rewrites history.
- **Submitting a new tier ladder replaces the whole set atomically, not per-tier CRUD** — matches
  this codebase's existing versioned-config pattern (`WithdrawPolicy`,
  `createActiveRuleVersion`/`createActiveGatewayFeeRateVersion`): the previous
  `PlatformCommissionRule` (with all its tiers) is deactivated and a brand-new rule + tier set is
  created in one transaction. A past `BrandPayout.commissionRuleId`/`platformCommissionTierId`
  always points at the exact rate that applied when it was created — later edits never retroactively
  touch it.
- **`createPlatformCommissionRuleSchema` enforces the whole ladder is contiguous, starts at Rs 0,
  and the top band is open-ended** before it can ever become active — a gap would mean some price
  has no matching tier, which `computeTieredPlatformFee` treats as a hard error at checkout time
  rather than silently charging `0`. Validating this at submission time, not checkout time, is the
  only way to guarantee it never happens in production.
- **Gateway fee rates are versioned per `PaymentMethod`, scoped to `ESEWA`/`KHALTI` only** — `COD`
  is hardcoded to `computeGatewayFee` returning `0` in code, never a configurable row, so an admin
  can never accidentally enter a nonsensical "estimate" for a cash transaction.
- **Exemptions are time-boxed (`startsAt`/`endsAt`) plus an independent `revokedAt`** — an admin can
  end an exemption early (`revokedAt`) without having to know or edit its originally-planned end
  date. `findActiveExemptBrandIds` checks both: `startsAt <= now <= endsAt AND revokedAt IS NULL`.
  Revoking (or letting an exemption expire) only affects _future_ checkouts — it never touches
  `BrandPayout` rows already created while the exemption was active, matching the snapshot-at-
  checkout principle above.
- Checkout throws a `503` if no `PlatformCommissionRule` is active — this should never happen in
  practice (one is seeded, see `prisma/seed.ts`), but failing the whole checkout loudly is safer
  than silently creating a payable with an undefined take-rate.
- **`platformFundedDiscountApplied` reads `OrderItem.platformDiscountAmount`, not the order's coupon
  code** — `toBrandPayoutView` flags a payout `true` whenever its own order item carried a
  platform-funded discount, without joining `CouponRedemption`/`Coupon` at all. This is exactly the
  spec's "your payout was unaffected" trust signal (`../coupons/README.md`) as a boolean a brand's
  payout list can render inline; it deliberately doesn't surface which coupon code, since the
  invariant this flag communicates — the brand's `grossAmount`/`platformFee`/`netAmount` are
  identical to a full-price sale — doesn't depend on which code funded the discount.
