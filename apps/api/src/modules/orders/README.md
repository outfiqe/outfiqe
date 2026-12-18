# Orders — checkout

## Purpose

Turns a shopper's cart (or a single Buy Now item) into a paid or cash-on-delivery order, then carries it through fulfilment, cancellation and returns — for the shopper, the admin team, and each brand shipping its own part of the order.

## Structure

- `order.errors.ts` — `orderErrors`, the errors this module raises from more than one place.
- `order.routes.ts`, `order.controller.ts` — the HTTP layer for shopper, admin and brand endpoints.
- `order.service.ts` — `orderService`, the only object the controller and other modules import. It holds the shopper/admin reads (`getOrder`, `listOrders`, `listAllAdmin`, `getOrderAdmin`) and `advanceFulfilment`, and spreads in every topic service below.
- `order.repository.ts` — `orderRepository`: order reads and writes, payment-state changes (`markCancelled`, `markReturned`, `markRefunded`, `failUnsettledPayment`, `markNeedsManualRefund`), and `listSettledPurchasedProductIds`. Spreads in `orderFulfilmentGroupRepository`.
- `order.utils.ts` — the order, item, payment and admin view mappers, and `deriveOrderFulfilment` (the order-level fulfilment rollup, unit-tested in `order.utils.test.ts`).
- `order-tracking.utils.ts` — the order view's `trackingStage` (the customer stage of a hub-delivered order, `null` when every brand ships itself) and `promisedDelivery` (`{ from, by }` calendar dates, or `null`). The stage comes from `logistics/tracking/tracking.stage.ts`, a plain function file that imports nothing from orders, so orders can use it without loading the logistics module (which depends on orders). Each brand group in `shipments` also says its `fulfilmentMode`. The parcels, partner links and event timeline live in `logistics/customer-tracking/` (`GET /api/logistics/orders/:orderId/tracking`).
- `order.attribution.utils.ts` — creator attribution for each line (see "Attribution" below).
- `order.constants.ts` — `FULFILMENT_ADVANCE_FROM` (which statuses each step can move from), the audit target type, and the stale-shipment reminder settings.
- `order.jobs.ts` — the stale-shipment reminder job.
- `order.schemas.ts`, `order.types.ts` — request validation and response shapes.
- `checkout/` — one checkout, read top to bottom in `checkout.service.ts`: `orderCheckoutService.checkout` (idempotency) calls `checkoutOnce`, which runs each step below in order. The checkout and checkout-limits integration tests sit here too.
  - `checkout.lines.ts` — the lines being bought (the Buy Now item, or the cart) and the stock check before anything is priced.
  - `checkout.pricing.ts` — brand discounts, the coupon, delivery and COD fees (the rule lives in `calculateDeliveryCharges` in `../delivery-zones`; the zone comes from `resolveFeeValuesForLocation`), and the money check (`assertOrderMoneyInvariant`).
  - `checkout.attribution.ts` — which creator or build each line is credited to, and the commission tier and shares that follow.
  - `checkout.utils.ts` — `toAttributedOrderItems`, turning priced, attributed lines into order items (unit-tested).
  - `checkout.settlement.ts` — the commission rule, gateway fee and exempt brands loaded before the transaction, and the brand payout and creator commission rows written inside it.
  - `checkout.commit.ts` — the other writes inside the transaction: the cash-on-delivery stock decrement, the coupon redemption, and one fulfilment group per brand.
  - `checkout.after-commit.ts` — what happens only once the order is saved: domain events and the confirmation emails.
  - `checkout.types.ts`, `checkout.constants.ts` — the shapes passed between steps, and the endpoint name and statuses.
- `cancellation/` — `cancellation.service.ts` (`orderCancellationService.cancel`, whole-order cancel for admins and shoppers). The money part goes through the refund engine below.
- `returns/` — `return.service.ts` (`orderReturnService.markReturned`). The money part goes through the refund engine below.
- `refunds/` — partial and full refunds. See "Refunds" below. Files:
  - `refund.pricing.ts` — pure: units → exact amounts, coupon share, fees.
  - `refund.claim.ts` — in the transaction: reserves the units and money with guarded updates and writes the `OrderRefund` with its lines.
  - `refund.ledger.ts` — in the same transaction: brand payouts, creator commissions, coupon budget, optional restock, cancelling a brand's group once it's empty.
  - `refund.payment.ts` — after commit: Khalti partial refund, "cash not collected" for unpaid COD, or the manual queue; customer and ops emails; the `ORDER_REFUND_UPDATED` event; staff "mark as paid".
  - `refund.engine.ts` — `orderRefundEngine`, the two calls every flow uses: `claimAndApplyInTransaction` and `finishAfterCommit`.
  - `refund.service.ts`, `refund.controller.ts`, `refund.routes.ts` — staff "refund items", the refund lists and the manual queue.
  - `line-cancellation.*` — a customer cancelling single items.
  - `refund.outstanding.ts` — `calculateCashToCollect({ orderId, fulfilmentGroupIds, includesOrderFees })`: what an unpaid cash-on-delivery order still owes for some of its brands' items (each line's unrefunded share), plus the delivery and COD fees when asked. Logistics uses it for the cash a parcel collects.
  - `refund-destination.*` — the customer's refund details (Khalti, eSewa or bank) and staff reveal of a bank account number.
  - `refund-summary.utils.ts` — `summariseOrderRefunds`, the compact refund summary on the shopper order views (unit-tested).
  - `refund.jobs.ts` — the stale-pending sweep and the 3-day details reminder.
  - `refund.utils.ts`, `refund.constants.ts`, `refund.types.ts`, `refund.schemas.ts`, `refund.repository.ts`.
- `unavailable-items/` — a brand reporting items it can't supply, and staff approving (refunds the customer) or rejecting the report.
- `cancellation-requests/` — a brand asking to cancel its whole shipment (`POST /orders/brand/fulfilment-groups/:groupId/request-cancellation`, which stamps `cancellationRequestedAt`/`cancellationReason` and emails `OPS_NOTIFICATION_EMAIL`), and staff reviewing it: `GET /orders/admin/cancellation-requests` (cursor page, oldest first), `POST .../:groupId/approve`, `POST .../:groupId/reject` (needs a note). Files follow the usual `cancellation-request.*` layout.
- `fulfilment-groups/` — one shipment per brand: `fulfilment-group.service.ts` (the brand endpoints), `fulfilment-group.repository.ts` (`orderFulfilmentGroupRepository`, every `OrderFulfilmentGroup` read and write, including `setOrderFulfilmentRollup`), `fulfilment-group.utils.ts` (the brand-facing views, also used by `../brand-overview`; the detail view carries each line's `refundedQty` and `canReportUnavailable`, and its payout totals count only payouts that aren't `VOIDED` while still listing every line with its status, which uses the same "still with the brand" rule as customer line cancellations), and the integration tests.

Shared integration-test setup lives in `src/testing/integration/order-fixtures.ts`.

## Funnel

**User-facing:** a shopper checks out from their cart or with Buy Now, pays by eSewa/Khalti or chooses cash on delivery, and sees the order in their account. Each brand packs and ships its own part of the order from the brand dashboard. The shopper can cancel before it ships; the admin team can advance, cancel, refund, or mark an order returned.

**Technical:** `order.routes.ts` → `order.controller.ts` → `orderService` (or the topic service it spreads in: `checkout/`, `cancellation/`, `returns/`, `fulfilment-groups/`) → `orderRepository` / `orderFulfilmentGroupRepository` → Postgres via Prisma, inside one transaction per write. Checkout and payment confirmation publish domain events over Redis Streams for XP, notifications and commissions.

## Agreements before checkout

`POST /checkout` (cart and Buy Now) runs `requireAcceptedPolicies` for the user documents
(`../policies`). Reading, cancelling, refunds and delivery disputes are not gated.

## Only shoppers can buy

The buyer-facing routes — `POST /orders/checkout`, `GET /orders`, `GET /orders/:orderId`,
`POST /orders/:orderId/cancel` — are gated by `requireShopper` (`[requireAuth, requireRole(UserRole.CUSTOMER)]`),
not bare `requireAuth`. `CUSTOMER` is the whole buyer audience: creators shop too and are
`CUSTOMER`-role accounts with `isCreator` set; `BRAND_OWNER` and `ADMIN` are explicitly not
buyers. Before this, any authenticated account could complete a purchase. The cart routes
(`apps/api/src/modules/cart`) carry the same guard, since a cart is a checkout precursor. The
`/orders/brand/*` fulfilment routes keep their own `requireBrandOwner`, and `/orders/admin/*`
keep `requireAdmin`. (`requireShopper` is inlined in both `order.routes.ts` and `cart.routes.ts`,
matching the existing per-module `requireBrandOwner`/`requireAdmin` arrays; consolidating all
three into `#middlewares` is a reasonable follow-up.)

## Brand staff can't buy their own brand

A shopper with an active membership in the workspace of a brand (a CRM organization whose `linkedBrandId` is that brand) may not check out items of that brand. `checkoutOnce` calls `assertNotBuyingOwnBrand` inside the order transaction, right after the account lock, over the distinct brand ids of the lines. So a bag item added earlier, or a mixed bag holding one own-brand line, fails the whole checkout with `403 STAFF_OWN_BRAND_PURCHASE` and no order is created. It covers Buy Now and the bag, and every payment method, because they all pass through `checkoutOnce`. Deactivating the membership lifts the block; members of a workspace that is not a brand's are unaffected. The refused attempt is written to the brand activity log as a denied entry. The lookup lives in `#lib/own-brand-work.utils.js`; see `../crm-access/README.md`.

## Stock decrement timing depends on payment method

COD orders decrement stock immediately, inside the checkout transaction — there's no gateway step, so the order is as good as committed the moment it's placed. eSewa/Khalti orders do **not** decrement stock at checkout — only at payment verification (see the `payments` module). This matches "nothing is reserved while a payment is in progress": an abandoned eSewa session shouldn't hold the last unit of something hostage for up to an hour while the reconciliation sweep waits it out.

## Gamification events (`PRODUCT_PURCHASED`, `SALE_GENERATED`)

`checkoutOnce` publishes both, always **after** `prisma.$transaction` resolves, never inside it (same "no side effect inside the DB transaction" rule email-sending already follows here). `PRODUCT_PURCHASED` only fires for COD — eSewa/Khalti orders aren't genuinely purchased yet at checkout (`paymentStatus: INITIATED`, no money moved), so that half is `payments`' responsibility once a wallet payment actually settles (see `payments/README.md`). `SALE_GENERATED` fires once per `CreatorCommission` created here, for **every** payment method — commission creation already happens speculatively at order-placement time regardless of payment method (see `commissions/README.md`), so the XP event follows the same timing. See `xp/README.md` for what each event triggers.

## Gateway rate snapshot on the order

Checkout stores the gateway fee rate it read (`GatewayFeeRate.ratePercentBasisPoints`) on
`Order.gatewayFeeRateBasisPoints`, and `null` for cash on delivery. The margin report multiplies
the order total by this stored rate, so editing the rate later never changes past orders.

## Refund lines covered by Outfiqe

When a refund is covered by Outfiqe (`isRefundCoveredByOutfiqe`) the brand payout is left alone and
the refunded line is marked `OrderRefundLine.coveredByOutfiqe`, so the margin report can add up what
Outfiqe paid out of its own pocket.

## Transaction boundary

Everything read-only (cart contents, stock levels, attribution resolution, commission tier lookup) happens _before_ `prisma.$transaction` opens. Only the stock decrement, the order+items insert, and the commission inserts happen inside it — kept short deliberately, no gateway or email call is ever inside a transaction. Verified against the real DB: two concurrent checkouts for a size with exactly 1 unit left resolve to one success and one clean `ITEMS_UNAVAILABLE`, with final stock at 0.

## Settlement ledger: `BrandPayout` is created for every item, not just attributed ones

`checkoutOnce` creates one `BrandPayout` per order item inside the same transaction as
`CreatorCommission` — but unlike commissions (attributed sales only), **every** item gets one,
regardless of creator attribution. A brand is owed its cut of a sale whether or not a creator
sourced it; commission is an additional payout on top, not a substitute. The active
`PlatformCommissionRule` is read once before the transaction opens (a rule change mid-checkout
isn't a correctness issue — rule rows are deactivated, never deleted, so the FK stays valid
either way) and snapshotted onto each `BrandPayout` (`commissionRuleId`, `platformFee`), same
"never let a later rate change retroactively touch an existing payable" rule commission tiers
already follow. See `brand-payouts/README.md` for the fee math and lifecycle.

`orderService.cancel`'s transaction voids `PENDING` `BrandPayout` rows the same way it already
voids `PENDING` commissions — one more atomic conditional update, no new failure mode.

`brandId` is resolved per line (from the product, threaded through `lines`) purely for building
the `BrandPayout` row — it must **not** leak into the `OrderItem` create payload (`OrderItem` has
no `brandId` column). `items` is built by destructuring `brandId` back out of each line before
spreading it into the Prisma create call; this was an actual `PrismaClientValidationError` caught
by the checkout integration test, not a hypothetical one.

## Brand-funded discounts: `unitPrice` is resolved before anything else runs

`checkoutOnce` builds `lines` with `listUnitPrice` (the product's raw `Product.price`, read
server-side same as always), then — before computing `subtotal`, resolving attribution, or looking
up a creator's commission tier — batches a single `productRepository.findActiveDiscountsByProductIds`
call across every distinct product in the cart/buy-now line set and derives `pricedLines`, each with
`unitPrice` (`resolveBrandFundedUnitPrice(listUnitPrice, activeDiscount)`,
from `../discounts/discount.utils.js`) and `brandDiscountAmount` (`listUnitPrice - unitPrice`).
Every downstream computation — `subtotal`, the commission tier lookup
(`commissionRepository.findTierForPrice`), and `grossAmount` inside the settlement loop — reads
`pricedLines`, never the pre-discount `lines`. This is deliberate, not incidental: it's what makes
`BrandPayout.grossAmount = unitPrice × qty` stay true with **zero changes** to the settlement code
in the section above — a discounted order's payout math is byte-identical to a full-price order at
the discounted price, verified in `checkout/checkout.integration.test.ts`.

**Commission currently follows the discounted price, not list price** — `findTierForPrice` is
called with `pricedLines[index].unitPrice`, so a creator's flat per-band commission reflects what
was actually sold. This is the discount-architecture spec's own recommended default for "does a
brand discount reduce creator commission," not an arbitrary implementation choice, but it wasn't a
question this module could defer: checkout has to compute _some_ commission at write time. Worth
flagging back to the business rather than treating as silently settled — the spec's fuller
recommendation (replacing the flat band ladder with a percentage before running large brand sales,
to remove the "6% price cut drops a whole commission band" cliff) is explicitly a follow-up, not
built here.

Fetching discounts by `orderPlacedAt` (the same `Date` used for attribution resolution, not a fresh
`new Date()` per lookup) means a discount whose window starts or ends in the middle of a slow
checkout request is judged consistently against one instant, not two. A discount created _after_
`orderPlacedAt` naturally can't match `startsAt <= orderPlacedAt`, so an already-in-flight or
already-placed checkout is never retroactively affected — proven directly
(`checkout/checkout.integration.test.ts`, "never retroactively changes an already-placed order").

## Idempotency is claim-first, not check-then-write

`withIdempotency` (`#lib/idempotency.utils.js`) inserts a `RequestIdempotency` row with a pending sentinel _before_ running the handler — the unique constraint on `(userId, endpoint, key)` is what makes the claim atomic, done as an `INSERT ... ON CONFLICT DO NOTHING` so the loser finds out from the insert itself rather than from a second read. A losing concurrent request gets a `DUPLICATE_REQUEST` 409, not a silently-created second order. An earlier check-then-write version of this was tested and proven to let two concurrent requests both create orders; this version was verified to produce exactly one success and one 409 under the same conditions.

**A failed request frees its key only when the failure was a business rejection.** When the handler throws an `AppError` (items sold out, coupon exhausted, and so on), nothing was committed, so the claim is deleted and the shopper can retry with the same key. Before this, the pending row stayed forever and every retry with that key got a 409. Any other error keeps the claim: an unexpected failure might have happened after the order was already committed, and freeing the key then could create a second order on retry. Such keys expire with the 24-hour cleanup (`runIdempotencyKeyRetentionSweep`, wired in `src/jobs/scheduled-jobs.ts`).

**Callers can also pass the request body**, which is stored as a hash. The same key sent with a different body is then refused with `422 IDEMPOTENCY_KEY_REUSED` instead of silently replaying the first answer. Checkout doesn't pass a body yet, so its behaviour is unchanged; new endpoints should.

## Every stock change points back at its order

Checkout generates the order id before its transaction starts, so the stock decrement it makes can be written to the inventory ledger against that order in the same transaction (`../products/README.md`, "Inventory ledger"). Payment settlement and cancellation record their stock changes against the same order id.

## Cart lines are re-checked for sellability at checkout

`loadCartLines` (`checkout/checkout.lines.ts`) refuses the whole checkout with `ITEMS_UNAVAILABLE` (409, listing the offending `sizeIds`) when any cart row points at a product that is no longer `APPROVED`, is soft-deleted, or has a size belonging to a different product. A cart row is only a reference, so a brand can unpublish or delete a product after a shopper bagged it; Buy Now already guarded this, the cart path did not. The stock check alone cannot catch it, since `getStockBySizeIds` ignores product state.

## Cancel and return restock only the units not already refunded

`orderCancellationService.cancel` and `orderReturnService.markReturned` restock via `listUnrefundedStockLines` (`refunds/refund.pricing.ts`), i.e. `qty - refundedQty` per item, not the full `qty`. Units cancelled earlier through line cancellation were restocked at that moment (`restockUnits: true`), and a staff refund made with restock off deliberately kept those units out of stock; restocking the full line again would put units on the shelf that do not exist. `findForAdminAction` therefore selects `refundedQty`.

## Buy Now — a second, cart-bypassing line-item source

`checkoutBodySchema.buyNow` (`{ productId, sizeId, qty }`) lets the web app check out a single item without ever writing to `Cart`/`CartItem`. `checkoutOnce` branches before building `lines`: with `buyNow`, it independently re-fetches the product (must be `APPROVED`) and confirms the size actually belongs to it — the client-sent `productId`/`sizeId` are never trusted for price, same rule the cart path already follows — instead of reading `cartRepository.listItems`. Everything downstream (stock validation, the `$transaction`, `decrementStockForItems`, attribution, commission, idempotency) is unchanged, since it already operated on a generic `lines` array; only the cart-empty check and the final `clearCart` are skipped when `buyNow` is set, since there's nothing to clear.

A coupon on the Buy Now path follows the same branch: `checkoutBodySchema.couponCode` (optional) is only honoured when `buyNow` is set — a non-buy-now checkout still only ever spends the coupon stored on `Cart.appliedCouponCode`, never a client-supplied code, since a real cart's applied coupon is the one thing about it that already went through server-side validation on `POST /cart/coupon`. Buy Now has no equivalent stored state to trust, so accepting the code directly in the checkout body is the correct call, not a shortcut — see `../coupons/README.md` for the preview endpoint that lets the web UI show the discount first.

This exists because the checkout page only ever renders one persisted cart — a "Buy Now" button on a product page can't safely reuse that without either merging into the shopper's real cart (surprising, and no longer "just this item") or duplicating the whole atomic order-creation path a second time. Branching the line source was the smaller, lower-risk change.

## Attribution: `clickId` vs `referenceId`

`AttributionCandidate.clickId` is the click/tap event (`CreatorLookTagClick.id` or `CreatorLinkClick.id`) and feeds `CreatorCommission.tagClickId`/`linkClickId`. `AttributionCandidate.referenceId` is what the click points to (`CreatorLook.id` or `CreatorLink.id`) and feeds `OrderItem.attributedCreatorLookId`/`attributedLinkId`. These are different rows with different foreign keys — conflating them was an actual bug caught by the verification script (foreign key violation), not a hypothetical one.

A `CreatorLink` with `productId: null` is a general/profile link — it's treated as a candidate for whatever product was actually bought, not just one specific product. A product-scoped `CreatorLink` only counts for that product.

Only an approved creator whose account is not closed or banned can be credited from a post or a
link. A temporarily suspended creator keeps earning. A closed or banned creator is skipped, so the
next most recent eligible click earns instead, and nothing is paid back for the skipped period if
the account is reopened.

## Attribution: shopping from a build

`order.attribution.utils.ts` has three candidate sources: tag clicks, creator link clicks, and
`OutfitBuildVisit` rows. A visit is written when a shopper adds an item to their bag from a build
(`outfits/outfit-cart.service.ts`), recording the build and the locked version they saw. The
latest candidate inside the attribution window wins across all three, so a build visit and a
creator's link compete fairly. Builds removed by moderation no longer attribute.

`AttributionCandidate` is a discriminated union on `source`. A build sale sets
`OrderItem.attributedOutfitId`/`attributedOutfitVersion` (not `attributedCreatorId`, because a
build has many contributors), uses the `OUTFIT_BUILD` commission tier, and is turned into one
commission row per contributor by `resolveCommissionShares` (see `../commissions/README.md` for
the split rules). `SALE_GENERATED` events go out for the people's shares only; brands follow
their earnings in the wallet.

## Admin — fulfilment + cancel/refund (chunk 15)

`GET /orders/admin`, `GET /orders/admin/:orderId`, `PATCH /orders/admin/:orderId/fulfilment`,
`POST /orders/admin/:orderId/cancel` — all `requireAuth`+`ADMIN`, registered **before** the
buyer-facing `/:orderId` route (same "static paths first" ordering `creator-looks` already needed —
Express would otherwise match `/admin` against `/:orderId` and treat "admin" as an order id).

`GET /orders/admin` takes an optional `search` next to `status`/`cursor`, built by
`order-admin-search.utils.ts` (`buildAdminOrderSearchFilter`): a full uuid is an exact id match; a
4-8 hex short reference (`#28A55BF3`, with or without the `#`, any case) becomes a
`id >= '28a55bf3-0000-0000-0000-000000000000' AND id <= '28a55bf3-ffff-ffff-ffff-ffffffffffff'` range so the primary-key index serves it
(`id::text LIKE` would scan); an email matches the unique `users.email` exactly (as typed or
lower-cased); a Nepal phone (separators and `+977` stripped) matches the unique `users.phone`. Order
delivery phones (`orders.phone`) are not indexed, so they are deliberately not searched; anything
else matches nothing rather than falling back to a scan. Search composes with `status` and the
cursor.

**Fulfilment only moves forward, one step at a time**: `PLACED→PACKED→SHIPPED→DELIVERED`, each
transition an atomic conditional `updateMany` guarded by the specific status it must be leaving
(no skipping straight to `DELIVERED`, no re-doing a step). Moving to `DELIVERED` stamps
`deliveredAt` — this is the field chunk 10's commission-approval sweep has been waiting on since
nothing set it before this chunk. The admin advance is order-global: it moves **every** active
fulfilment group to the new status, stamps the matching timestamp, and recomputes the order rollup
(`fulfilmentStatus` + `fulfilmentSummary`) from the group statuses. `getOrderAdmin` returns
`fulfilmentGroups[]` (brand name, per-group status, tracking, and any brand cancellation request)
so an admin can see and act on each brand's shipment — see "Per-brand fulfilment groups".

**Cancel is cancel-and-refund-if-paid as one action**, not two separate admin clicks — matches how
an ops person actually thinks about it. Only orders that haven't shipped yet (`PLACED`/`PACKED`)
can be cancelled. If the order was already `PAID`, the refund happens _before_ the DB transaction
opens (external HTTP call to the gateway, same "never span a transaction across a network call"
rule as everywhere else in this codebase) via `paymentService.refund()`:

- **Khalti**: a real automated refund call. On success, the transaction records a `REFUND`
  `PaymentTransaction` row and sets `paymentStatus: REFUNDED`. On failure, it still cancels the
  order (stock and commissions don't wait on the refund succeeding) but sets `needsManualRefund`
  instead and emails ops — same accepted-limitation pattern as the sold-out-after-payment case in
  `payments/README.md`.
- **eSewa/COD**: no automated API exists, so this is pure record-keeping — the admin action itself
  _is_ the confirmation that a human already refunded the buyer outside Outfiqe. Always "succeeds."

Restoring stock and voiding commissions happen inside the same DB transaction as the cancellation
itself (`productService.restoreStockForItems` + `commissionRepository.voidForOrder`, both already
proven atomic patterns from earlier chunks) — one atomic unit, not three separate writes that
could partially apply.

**Stock is only restored if it was ever decremented.** A COD order decrements at checkout; a
wallet order decrements only at settlement (`paymentStatus: PAID`). Cancelling a wallet order that
never got past `INITIATED`/`FAILED` (an abandoned or failed gateway hand-off, which the buyer can
now do from the order page — see `apps/web/src/features/orders/README.md`) held no stock, so
`restoreStockForItems` is skipped for it — running it unconditionally would credit inventory that
was never taken. Commission/payout voiding stays unconditional: those rows are created
speculatively at checkout for every payment method and a `PENDING`-guarded void is a safe no-op
when there's nothing to void.

**Cancelling an unpaid wallet order also fails the payment side.** `cancel` leaves `paymentStatus`
alone for a COD (`DUE`) or paid (`REFUNDED`/`needsManualRefund`) order, but for one still
`INITIATED` it sets `paymentStatus: FAILED` and flips every pending `PaymentTransaction` to
`FAILED` in the same transaction (`failUnsettledPayment` + `failPendingTransactions`). Without
this, `fulfilmentStatus` went `CANCELLED` while `paymentStatus` stayed `INITIATED`, so the web
order page still treated it as "awaiting payment" and offered Resume/Cancel buttons that then
409'd. `paymentService.initiate` also refuses outright once `fulfilmentStatus === CANCELLED`
(`ORDER_CANCELLED`), so a stale client can't start a new attempt on a cancelled order.

## Admin — "Returned / returned to origin"

`POST /orders/admin/:orderId/return` with `{ reason }` handles a parcel that came back: refused
at the door, returned by the courier, or sent back after delivery. It works on `SHIPPED` and
`DELIVERED` orders only and moves the order and every group to `RETURNED` (the rollup treats a
returned group like a cancelled one when working out progress).

In one transaction it marks the order returned (a conditional update, so a double click returns
`409` instead of restocking twice), puts the stock back through the stock ledger
(`ORDER_RESTORE`), voids every commission row not yet paid, and voids the brand payouts that
haven't been withdrawn yet. It then counts the commission already paid and the payouts already
withdrawn; when either is above zero the response says `needsClawback: true`, and the admin
screen tells finance to recover that money by hand.

The refund runs **after** the transaction commits, unlike cancel. The status change is what
decides which admin call wins, so only that one call refunds; refunding first would let two
quick clicks refund twice. A failed or thrown refund sets `needsManualRefund` and emails ops.
The action is written to `PlatformAuditLog` (`order.returned-to-origin`) with the reason and the
counts.

## Admin — Returned / returned to origin

`POST /orders/admin/:orderId/return` (`ordersManage`, with a reason) handles a parcel that comes
back after it left: refused at the door, undeliverable, or returned after delivery. There is no
courier integration; an admin records it. Only `SHIPPED` or `DELIVERED` orders qualify, and only
brand-shipped ones: an order with any group delivered through the Outfiqe hub answers
`409 RETURN_CHECKED_IN_AT_HUB`, because its return is the hub checking the real parcel back in
(`logistics/returns/`).

**Fees on a refund that empties the order** come back when the cause returns fees, and also
whenever nothing has been paid yet (cash on delivery still due): a refused cash order owes
nothing, so its delivery and COD fees are dropped rather than left unpaid
(`refunds/refund.claim.ts`). `PARTNER_FAILED` (the delivery partner lost or damaged it) returns
fees and releases coupon budget, like the hub's own failures.

In one transaction it moves the order and its fulfilment groups to `RETURNED` (stamping
`returnedAt`/`returnReason`, guarded by the status it is leaving, so a double click returns
`409` the second time), puts the stock back through the ledger (`ORDER_RESTORE`), voids every
commission row not yet paid, and voids the brand payout if it is still `PENDING` or `AVAILABLE`.
Rows already paid out (`PAID` commission, `WITHDRAWN` payout) are counted, not touched; the
response says `needsClawback` and the admin page shows a warning so finance can recover the
money by hand.

The refund runs **after** that transaction, and only for a `PAID` order. Unlike cancel, it does
not refund first, because a return can only happen once and the guarded status change has to
win before any money moves. A refund that fails or throws marks `needsManualRefund` and emails
ops. Every return is written to `PlatformAuditLog` (`order.returned-to-origin`) with the counts.

## Buyer self-service cancellation

`POST /:orderId/cancel` (any authenticated user, no admin role) is the same `orderService.cancel`
transaction as the admin path above — `cancel` takes a `CancelOrderActor`
(`{ type: "ADMIN"; adminUserId } | { type: "BUYER"; userId }`) instead of assuming an admin. A
`BUYER` actor gets an extra ownership check (`order.userId !== actor.userId` → `404`, not `403` —
same "don't reveal another user's order exists" reasoning used elsewhere) before the existing
`CANCELLABLE_FULFILMENT_STATUSES` window check, so a buyer can only ever cancel their own
`PLACED`/`PACKED` order, same restriction admin already enforces. `reason` is optional on this
route (defaults to `"Cancelled by buyer"`, filled in by the controller) — required and
admin-authored on the admin route, same schema-per-route split `cancelOrderSchema`/
`cancelMyOrderSchema` already follows for other admin-vs-buyer field differences in this module.

The `PLACED`/`PACKED` window lives in one place — `CANCELLABLE_FULFILMENT_STATUSES` in
`order.constants.ts` — used both by `cancellation.service.ts` (the guard and `markCancelled`) and
by `toOrderView`, which exposes it to the shopper app as an order-level `canCancel` boolean
(`isOrderCancellable`). The web keys its "Cancel order" button off that field instead of
re-deriving the rule from `fulfilmentStatus`, so the server stays the single source of truth for
whether an order can still be called off.

Brands don't cancel directly — a brand can only **request** cancellation of its own fulfilment
group (`POST /orders/brand/fulfilment-groups/:groupId/request-cancellation`), which flags the group
for an admin. The actual cancel + refund stays this `orderService.cancel` transaction, run by an
admin, because a single order can hold items from multiple brands and the refund/stock/coupon math
is whole-order today. See "Per-brand fulfilment groups" below.

## Checkout only takes orders Outfiqe can deliver

Every order goes through Outfiqe delivery (see the logistics README).

**User-facing:** a shopper picks a delivery address. Checkout then says one of three things:

- every brand in the bag can be delivered there;
- which brands it can't deliver there yet (payment stays locked until the address or the bag
  changes);
- cash on delivery isn't available there.

**Technical:**

- `GET /orders/checkout/delivery-coverage?locationId=&buyNowProductId=&buyNowQty=` (shopper only, 60 a minute):
  - `checkout.delivery-coverage.ts` reads the lines in the bag (or the Buy Now product, `buyNowQty` defaulting to 1).
  - It asks `logisticsFlowService.resolveDeliveryCoverageForBrands`, which takes each brand's default
    active pickup location and its `locationId` (a brand whose default pickup has no `locationId`
    is undeliverable).
  - It returns `canDeliver`, `canPayCashOnDelivery`, the names of the brands it can't deliver,
    `isAreaServed` (does any courier deliver to that place at all; the page says "We don't deliver to
    <place> yet" instead of naming brands when it doesn't) and `quote`.
  - `quote` is `{ deliveryFee, codHandlingFee, freeDeliveryThreshold, estimatedDelivery }` for the
    server-side subtotal of the lines (brand discounts applied, no coupon), through
    `deliveryZoneService.quoteForLocation` with cash on delivery, so `codHandlingFee` is the fee a
    cash order would carry and `deliveryFee` matches what checkout will charge. It is `null` for an
    empty bag.
  - A `locationId` that is unknown, inactive or not a municipality or area is `422 LOCATION_NOT_SELECTABLE`.
- `POST /orders/checkout` checks the same thing through `planCheckoutFulfilment` →
  `toCheckoutHubAssignments`, before anything is written:
  - `422 DELIVERY_UNAVAILABLE` names the `brandIds` it can't deliver;
  - `422 COD_UNAVAILABLE_AREA` means no partner there collects cash.
- Every group checkout creates is `OUTFIQE_LOGISTICS`, `AWAITING_BRAND`, with a pickup code.

The page check is for the shopper; the server check is the one that counts.
Coverage can change between the two, for example when a hub is closed.

## Per-brand fulfilment groups

An order is split into one **`OrderFulfilmentGroup`** per `(order, brand)` — the unit a brand
actually fulfils. `checkoutOnce` creates the groups inside the same transaction as the order,
payouts and commissions, and points each `OrderItem` at its group. Every existing order was
backfilled the same way (`prisma/backfill-order-fulfilment-groups.ts`, idempotent on the
`orderId + brandId` unique key).

**Two status fields, deliberately separate** (the Shopify model):

- `OrderFulfilmentGroup.status` — the per-shipment lifecycle (`PLACED → PACKED → SHIPPED →
DELIVERED`, or `CANCELLED`), reusing the existing `FulfilmentStatus` enum. This is what a brand
  advances.
- `Order.fulfilmentSummary` — a new coarse enum (`UNFULFILLED | PARTIALLY_SHIPPED | SHIPPED |
FULFILLED | CANCELLED`) derived from the groups. This is the order-level truth for UI.
- `Order.fulfilmentStatus` (the old enum) is **kept and recomputed as the least-progressed
  non-cancelled group**, purely so every pre-existing filter/badge/query keeps working untouched.
  The nuance lives in `fulfilmentSummary`, not here.

`deriveOrderFulfilment(groupStatuses)` (`order.utils.ts`, unit-tested against the full matrix) owns
both. **Cancelled groups are ignored for progress** unless every group is cancelled — one brand
cancelling its shipment on a two-brand order must not hold the order back from `FULFILLED`.

**Brand endpoints** — `GET /orders/brand/fulfilment-groups`, `GET
/orders/brand/fulfilment-groups/:groupId`, `PATCH /orders/brand/fulfilment-groups/:groupId`, `POST
/orders/brand/fulfilment-groups/:groupId/request-cancellation`. All `requireAuth`+`requireBrandWorker` (the brand owner, or an active member on the brand's tenant host),
resolve the caller's brand via the shared `requireBrandAccess(actor, ...)` (`orders:view` for reads, `orders:handle` for state changes), and scope every query to that brand —
another brand's group is a `404`, never a `403` (same "don't reveal it exists" reasoning as buyer
order access). The `PATCH`/`POST` writes carry `brandFulfilmentRateLimit`. Advancing a shipment, requesting its cancellation and reporting items unavailable are refused with `403 BRAND_SELF_DEALING` (and a denied activity entry) when the person acting is the buyer of the order, whether they work for the brand as owner or as workspace staff.

The **brand-safe detail** returns this brand's line items with their full price/discount breakdown,
the buyer ship-to **name, phone and address** (a brand hands the parcel to a courier — the phone is
operationally required, especially for COD in Nepal), this brand's `BrandPayout` figures for the
group (gross / platform fee / gateway fee / net), and the order-level `fulfilmentSummary`. It does
**not** expose other brands' line items, the buyer's email, or the payment/transaction log. (This
reverses the earlier "brands see item-level rows, no PII" decision — see the git log — because
brands now self-fulfil, which is what a single-order detail page is for.)

For groups Outfiqe delivers (`fulfilmentMode = OUTFIQE_LOGISTICS`):

- `shipTo` is `null`, because those brands never hand a parcel to a courier.
- The brand can't advance the status itself (`409 DELIVERED_BY_OUTFIQE`). It only marks the items
  ready for pickup, through `../logistics`.

`advanceBrandFulfilmentGroup` uses the same forward-only, one-step transition guard as the admin
path (`FULFILMENT_ADVANCE_FROM`), scoped by the group's current status in the `updateMany` `where`.
Marking a group `SHIPPED` requires `carrier` + `trackingNumber` (Zod `.refine`). After a successful
advance it recomputes the order rollup in a transaction and publishes `ORDER_STATUS_CHANGED`
**only when the order-level status actually moved** (so a partial advance on a multi-brand order
doesn't fire a premature "delivered" notification). Orders with no groups (legacy rows before the
backfill ran) fall back to deriving the rollup from the incoming status.

`requestBrandFulfilmentGroupCancellation` only flags the group (`cancellationRequestedAt` +
`cancellationReason`) and logs for ops — the actual cancel + refund stays `orderService.cancel`, an
admin action. `getOrderAdmin` surfaces the request (and every group's status/tracking) so an admin
can act on it.

**Deferred, on purpose:**

- **Per-group cancel with per-group refund math.** `orderService.cancel` is whole-order: full
  refund, all stock restored, all payouts/commissions voided, whole coupon budget released,
  `assertOrderMoneyInvariant` over the whole order. A partial cancel needs partial gateway refunds
  (eSewa/Khalti support unknown), proportional coupon-budget release, a new partial money
  invariant, and product calls (refund the delivery fee on a partial cancel? a COD order where
  nothing was captured?). That's its own project; the brand request + admin visibility is the 80%
  that unblocks the workflow.
- **Phone-number masking / relay.** The brand sees the real number today. A masked relay needs a
  telephony provider, a rented number pool, per-shipment assignment and call/SMS webhooks — a
  privacy enhancement on a working system, worth doing when volume justifies the cost.

## `Order.deliveredAt` is stamped from the group rollup, not the group itself

`setOrderFulfilmentRollup` (`fulfilment-groups/fulfilment-group.repository.ts`) is the single place that writes
`Order.fulfilmentStatus`/`fulfilmentSummary` after any group changes — the admin advance path and
`advanceBrandFulfilmentGroup` both funnel through it. It also stamps `Order.deliveredAt` the moment
the recomputed rollup reaches `DELIVERED`, guarded by `deliveredAt: null` so it's only ever set
once. This is the field `commission.repository.ts`/`brand-payout.repository.ts`'s
`findApprovableIds` sweeps read (`fulfilmentStatus = DELIVERED AND deliveredAt <= cutoff`) to mature
commissions and brand payouts — before this, a brand marking its own shipment delivered moved the
order to `DELIVERED` without ever stamping the timestamp those sweeps depend on, so a brand-fulfilled
order's commission/payout could never mature. On a multi-brand order this only fires once every
group has delivered (`deriveOrderFulfilment` only reaches `DELIVERED` there), never on the first
brand to ship.

`refreshOrderFulfilmentRollup(client, orderId)` (same file) runs the whole recompute in one call:
it reads the group statuses, applies `deriveOrderFulfilment` and calls `setOrderFulfilmentRollup`.
The `logistics` module uses it after every applied tracking event, so hub-delivered orders follow
exactly the same rollup and `deliveredAt` rules as brand-shipped ones.

When the rollup reaches `DELIVERED`, `setOrderFulfilmentRollup` also moves a cash-on-delivery
order from `paymentStatus: DUE` to `PAID`, but only when Outfiqe's delivery partners collected all
of it:

- at least one group went through the hub (`OUTFIQE_LOGISTICS`), and
- no `BRAND_SHIPS` group is still open (cancelled or returned ones don't count).

A brand that ships its own part collects its own cash, and nothing records that yet, so a mixed
order stays `DUE`, the same as a brand-only COD order always has. Because it runs inside the
rollup, the same rule applies when a refund closes the last undelivered parcel and leaves the rest
delivered. Once `PAID`, a later refund on the order is real money back and goes through the manual
refund queue, not the "cash not collected" path. What the partner collected and paid back to
Outfiqe is tracked per parcel in `logistics/cod`.

## Stale-shipment reminder digest

A brand can mark a group `SHIPPED` and then never come back to mark it `DELIVERED` — there's no
courier webhook doing this automatically yet (see the deferred phone-masking note above for the
same "manual for now, automate when volume justifies it" stance). `runStaleShipmentReminderDigest`
(`order.jobs.ts`) runs daily (`STALE_SHIPMENT_REMINDER_INTERVAL_MS`,
`scheduled-jobs.ts`), finds every brand with at least one group stuck at `SHIPPED` for more than
`STALE_SHIPMENT_REMINDER_MIN_AGE_DAYS` (7) days (`listBrandsWithStaleShippedShipments`), and emails
each one a single digest naming how many shipments need attention, linking to `/manage-orders`.

This is a nudge, not an automatic status change — it never marks anything `DELIVERED` on a brand's
behalf, since only the brand (or an admin) actually knows a parcel arrived. Deliberately plain email
rather than the in-app notification stack `tag-review-reminder-digest` uses
(`NotificationType`/`packages/types`/`packages/components` bell routing) — that stack is worth it
for a high-volume, cross-app notification; at current order volume a single scheduled email covers
the same need without a new migration or cross-package churn. Worth upgrading to an in-app
notification once shipment volume makes an email easy to miss.

## Refunds

Every refund, whole order or a single unit, goes through `refunds/` and leaves an `OrderRefund`
with one `OrderRefundLine` per item. Refunds are recorded, never edited away.

**User-facing:**

- Staff refund any units from the admin order page ("Refund items"), choosing the reason and
  whether to put the stock back.
- A customer cancels single items from their order page while those items are still with the
  brand.
- A brand reports items it can't supply. Staff approve, which refunds the customer, or reject.
- When the money can't go back automatically, the customer gets an email and a notification
  asking where to send it, fills in Khalti, eSewa or bank details on their order page, and staff
  pay it from the manual refund queue and enter the transfer reference.
- An online payment that verifies after the last unit sold out is refunded in full (every unit plus
  the delivery fee) with cause `SOLD_OUT_AT_PAYMENT`, from `payments/payment.service.ts`. It is not
  staff-selectable. `payments/payment.sold-out-backfill.ts` (script `db:backfill:sold-out-payment-refunds`)
  gives the same refund to older orders that were cancelled without one.

**Technical:** a flow opens a transaction and calls `orderRefundEngine.claimAndApplyInTransaction`
(claim → ledger), then calls `finishAfterCommit` (pickup cancellation announcements → payment).

1. Price the lines (`refund.pricing.ts`). Each item's net is `unitPrice × qty − its coupon share`.
   Refunding units `k..k+n` pays `floor(net × (k+n) / qty) − floor(net × k / qty)`, so every
   refund of a line adds up to exactly its net. Delivery and COD fees come back only in the refund
   that empties the order, and never for a customer refusal.
2. Claim (`refund.claim.ts`). `refundedQty` and `Order.refundedAmount` are moved with guarded
   updates on the values just read. A second refund racing for the same units gets
   `409 REFUND_CHANGED_MEANWHILE`. A database check keeps `refundedQty` within `qty` and
   `refundedAmount` within `total`.
3. Ledger (`refund.ledger.ts`):
   - Brand payout: shrinks in proportion to the units refunded. Outfiqe's fee for the kept units is
     the full-line fee (rebuilt from the payout's stored `commissionRuleId`) × kept ÷ bought, worked
     out from the full line every time so repeated refunds don't drift. A fully refunded line voids
     the payout. A withdrawn payout is flagged `needsManualClawback`.
   - Who pays: the refund comes out of the brand's payout unless Outfiqe covers it
     (`isRefundCoveredByOutfiqe`). Outfiqe covers a goodwill refund (`STAFF_ADJUSTMENT`) on any
     shipment, and a delivery partner failure (`PARTNER_FAILED`) only on Outfiqe delivery
     (`OUTFIQE_LOGISTICS`), because a brand shipping itself chose its own courier. Either way the
     brand must have handed the goods over (shipped or delivered, or collected by a rider) and the
     units mustn't be restocked. Then the payout is left
     untouched and the audit entry counts the line as `outfiqeCoveredLineCount`. Everything else
     (brand couldn't supply, failed hub check, customer cancel or refusal, return, sold out at
     payment, or a goodwill refund while the goods are still with the brand) stays with the brand,
     because the brand either caused it or kept the goods.

- **Staff can't fully refund a cash parcel that is on its way.** On a cash-on-delivery order with
  nothing collected yet, a staff refund (`refund.service.ts`, through `checkBeforeClaim`, so it runs
  on the order read inside the refund transaction) is refused with `409
REFUND_WHILE_CASH_PARCEL_ON_THE_WAY` when any refunded line's shipment is `SHIPPED` (the brand
  marked it shipped, or the hub handed the parcel to the delivery partner, which rolls the group up
  to `SHIPPED`). A parcel still being collected, checked or packed at the hub can be refunded,
  since the hub just reprints the label with the new cash amount. The exception is when the cause is
  `PARTNER_FAILED` (`isRefundBlockedWhileCashParcelOnTheWay`). Otherwise a goodwill refund there
  would hand the shopper the parcel for free while Outfiqe paid the brand. A refusal comes back
  through Mark as returned or the hub's return check-in instead, and anything else waits until
  delivery. Only the admin refund window applies it (`refundOrderItemsFromRefundWindow`, the
  `POST /orders/admin/:orderId/refunds` controller). The hub's inspection failures and return
  check-ins reuse `refundOrderItems` without it, because those parcels are at the hub or already
  coming back, not with the shopper. System refunds don't go through it either.
  - Creator commission: unchanged while at least one unit is kept, voided when every unit is
    refunded.
  - Coupon budget: when Outfiqe or the brand caused the refund, the platform-funded part of the
    refunded coupon share is released, tracked in `CouponRedemption.releasedAmount`. When the order
    empties, the redemption is released too.
  - Stock: put back only when the caller asks (customer cancellation, staff choice), with source
    `ORDER_REFUND` and the refund id.
  - A brand group with every unit refunded is cancelled if it hasn't left the brand: brand-shipped
    groups directly, hub pickups through a `CANCELLED` tracking event so the rider isn't sent.

4. Pay (`refund.payment.ts`, after commit):
   - COD not yet collected → `CASH_NOT_COLLECTED`, settled at once: the rider collects less.
   - Khalti → partial refund through the API (amount in paisa). Success records a `REFUND` payment
     transaction with the amount and sets the order to `PARTIALLY_REFUNDED` or `REFUNDED`.
   - Anything else, or a failed Khalti call → `NEEDS_MANUAL`, `Order.needsManualRefund`, an ops
     email, and a customer request for refund details if we don't have them.

## The shopper order views carry a refund summary

`GET /orders/:id` and the paginated `GET /orders` each include `refundSummary`: `cancelledUnitCount`, the distinct refund `causes`, `amountOffCashPayment` (cash-on-delivery refunds, "taken off what you pay"), `amountRefunded` (money already back), `amountComingBack` (online refunds still pending or being paid by staff) and `amountAwaitingDetails` (manual refunds with no saved refund destination yet).

It is computed in `summariseOrderRefunds` from the order's refund rows (cause, status, method, total, line quantities) and whether a refund destination exists. Both reads load those rows and the destination id in the same query as the order (`withRefundSummary` in `order.repository.ts`), so the orders page can show "Action needed: add refund details" per order with no extra request and no per-order lookup. The per-order refund rows are bounded by the order's item count.

## Refund rules and why

- **Item cancellation and "can't supply" reports work for every brand**, including older
  brand-shipped orders. What decides it is whether the shipment is still with
  the brand (`isGroupStillWithBrand`): `canCancel` on the order view, `canReportUnavailable` on
  the brand's shipment view, and a `409` from the endpoints once it has left. The engine, staff
  "refund items" and the manual refund queue run the same way for everyone.
- **Claim first, pay after commit.** The units and money are reserved in the database before any
  gateway call. A crash between the two leaves a `PENDING` refund, which the 5-minute sweep moves
  to the manual queue with a note to check the gateway before paying. It is never retried
  automatically, because a lost Khalti reply may already have paid it.
- **Proportional brand fees, not a recalculated tier.** Recalculating the tier on the smaller line
  would charge brands more per unit because a customer changed their mind, and could jump tiers.
  Agreed with the business on 2026-10-16.
- **Commission is per order line, so it isn't cut on a partial refund.** The creator earns a fixed
  tier amount per line whatever the quantity. Cutting it would pay less than if the customer had
  simply bought the smaller amount.
- **eSewa has no refund API in our integration**, so eSewa refunds are paid by staff.
  `paymentService.refund` now reports them as not done (it used to report them as succeeded, which
  marked unpaid refunds as `REFUNDED`).
- **Whole-order cancel and return keep their own order-level stock restore** (`ORDER` source),
  and use the engine with `restockUnits: false` for the money. A whole-order cancel refunds only
  what hasn't been refunded already.
- **Bank account numbers are encrypted** with the same key as brand bank accounts. Customers and
  the queue see only the last 4 digits. Staff reveal the full number through an audited endpoint.
- **Customer refund details lock once nothing is waiting.** They can be saved or changed only
  while the order has a refund in the manual queue.
- **Item cancellation checks run inside the claim transaction** (`checkBeforeClaim`), so a brand
  marking the order shipped at the same moment can't slip a cancellation through. A cancellation
  that would leave a coupon order below the coupon's minimum spend is refused; cancelling
  everything is still allowed.

## Brand cancellation requests

A brand that ships its own orders can ask to cancel its whole shipment. The request only flags the group; nothing is refunded until staff decide, and the shipment can't be advanced while the flag is set. Staff see the pending requests next to the unavailable-item reports in the admin "Can't supply" page.

- **Approve** runs in one transaction: the flag is cleared with a guarded update (`cancellationRequestedAt` still set, group not closed), then every remaining unit of the group is refunded through the refund engine (`BRAND_UNAVAILABLE`, `restockUnits: false`, the brand's reason in the refund reason), and a brand incident (`UNAVAILABLE_ITEM`, keyed `cancellation-request:<groupId>`) is recorded. The refund ledger then cancels the emptied group and rolls the order up. The brand is emailed and a platform audit entry is written after commit.
- **Reject** clears the flag so the brand can keep fulfilling, audits it with the staff note, and emails the brand the note.
- The guarded flag-clear is the concurrency control: two staff pressing the same button, or approve racing reject, produce one winner and a `409 CANCELLATION_REQUEST_ALREADY_RESOLVED` for the other. An unknown shipment is a `404`.
- Approval is refused with `409 SHIPMENT_ALREADY_ON_ITS_WAY` once the shipment has left the brand (the same `isGroupStillWithBrand` rule as customer line cancellations); staff should decline it or handle the parcel as a return.
- Approval is not stored as a status: the flag is cleared and the refund, incident and audit rows are the record, so the queue only ever lists requests that still need a decision.

## Receipts

- `receipt/` serves `GET /api/orders/:orderId/receipt` to the order's own buyer and
  `GET /api/orders/admin/:orderId/receipt` to the platform orders permission.
- A receipt lists the order's lines, discounts, fees, total and payment, with each seller's business
  details and the platform's filled business details. It is not a tax invoice and works out no tax.
- Seller details are read at the time of viewing from a `VERIFIED` brand verification, and are
  empty for a brand without one.

## Brand activity log

Brand-side shipment writes are recorded in the brand activity log (see `../brand-activity/README.md`). Advancing a shipment (`ORDER_ADVANCED`, with the old and new status) and requesting its cancellation (`ORDER_CANCELLATION_REQUESTED`) write their entry in the same transaction as the update, and the controller passes the `BrandActor`. Reporting items unavailable (`ORDER_ITEMS_REPORTED_UNAVAILABLE`) records the order item ids and quantities. Entries target the fulfilment group id and never hold the cancellation reason text or any buyer name, phone or address. The order rollup and the status event run after the transaction commits, as before.
