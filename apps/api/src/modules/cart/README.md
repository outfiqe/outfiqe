# Cart

## Purpose

The shopper's persisted bag: one `Cart` per user, holding `CartItem` rows plus the delivery place (`locationId`, with `city` as its label)
and (since the discount-architecture work) an `appliedCouponCode`. Nothing here is trusted at
checkout — `orders` re-resolves stock, price, and coupon validity independently — this module exists
to give the shopper an accurate preview before they get there.

## Structure

- `cart.repository.ts` — `getOrCreateCart`/`listItems`/item CRUD/`updateLocation`/
  `updateAppliedCouponCode`; `clearCart` also resets `appliedCouponCode`, since a cleared cart has
  nothing left for a stored code to apply to.
- `cart.service.ts` — `buildCartLines` fetches a cart's items once, batching stock, active brand
  discounts, and coupon-eligibility attributes (brand/category/product-type) per distinct product —
  the same batched-lookup shape `orders`' checkout uses, so a 10-item cart is a handful of queries,
  not one per item. `buildCartView` composes that into the full response; `applyCoupon`/`removeCoupon`
  mutate `appliedCouponCode` and re-render the view.
- `cart.types.ts` — `CartItemView` (per-item, includes `listUnitPrice`/`discountPercent` for the
  struck-through price), `CartView` (adds `platformDiscountTotal`/`appliedCoupon`).
- `cart.controller.ts`/`cart.routes.ts` — `GET /`, item CRUD, `PATCH /location`, and
  `POST`/`DELETE /coupon`. Every route is gated by `requireShopper`
  (`[requireAuth, requireRole(UserRole.CUSTOMER)]`) — a cart is a checkout precursor, and only
  `CUSTOMER`-role accounts (regular shoppers and creators) buy; `BRAND_OWNER`/`ADMIN` get 403.
  See `../orders/README.md` "Only shoppers can buy".

## Funnel

**User-facing:** adding, updating, or removing an item, or changing the delivery place, all return
the same full `CartView` — the client never has to separately re-fetch after a mutation. Applying a
coupon works the same way: `POST /coupon` returns the repriced cart with `appliedCoupon` set (or a
clear error if the code doesn't apply), `DELETE /coupon` clears it.

**Technical:** `buildCartView` calls `resolveBrandFundedUnitPrice` (`../discounts`) per item for the
effective price, then — if a coupon code is stored — calls `couponService.resolveForContext`
(`../coupons`) to preview the coupon's value against the cart's current eligible lines. That preview
call is wrapped in a try/catch (`previewCoupon`): a coupon that's expired, exhausted, or otherwise
no longer valid just renders as "not applied" rather than failing the whole cart read — the stored
code is left alone so a fresh apply attempt still surfaces the real reason. `applyCoupon` is the one
place that doesn't swallow the error: it calls `couponService.resolveForContext` directly so an
invalid code fails loudly with a specific `AppError` code, and only stores the code once validation
actually passes.

## Non-obvious rationale

- **The coupon preview here is informational only.** `orders`' checkout never reads anything this
  module computed — it re-fetches the cart's raw items and `appliedCouponCode` and re-runs the same
  validation from scratch. If this module's preview and checkout's real resolution ever disagreed
  (a race, a bug), checkout's answer is the one that moves money; this module's is just what the
  shopper sees before they get there.
- **`hasBrandDiscount` (fed into `stacksWithBrandDiscount` filtering) is derived from whether an
  active discount exists for the product, not from comparing `unitPrice` to `listUnitPrice`** — both
  end up equivalent in practice, but checking the discount lookup directly is what `orders`' checkout
  does too, so both paths can never disagree about which lines count as "already discounted."
- **A size must belong to the product it is added under.** `addItem` rejects a mismatched
  `productId`/`sizeId` pair with 404, and `addItems` (used by the outfits bulk add) silently skips
  such lines, the same way it already skips sizes that no longer exist. The cart row stores both
  ids independently, so nothing at the database level stops a mismatch: `orders` checkout prices a
  cart line from the product but decrements stock on the size, so `loadCartLines` re-checks the
  pairing and answers `ITEMS_UNAVAILABLE` for rows that predate this validation.
- **A bagged product that was withdrawn is shown as sold out.** `isCartRowSellable`
  (`cart.utils.ts`) is false for a product that is no longer `APPROVED`, is soft-deleted, or does
  not own the row's size. `buildCartLines` then reports such a row with `availableStock: 0` and
  `soldOut: true`, so the existing sold-out treatment applies: it is left out of the subtotal, the
  item count and coupon eligibility, and the shopper sees the same state as any unavailable item.
  `orders` checkout uses the same predicate to refuse the purchase.

**The place must be a selectable location.** `PATCH /cart/location` `{ locationId }` runs
`locationService.resolveSelectableLocation` (`422 LOCATION_NOT_SELECTABLE` unless the node is an
active municipality or area), stores `locationId` and the location's label as `city`, and returns the
cart. The cart view carries both. The delivery fee comes from
`deliveryZoneService.resolveFeeValuesForOptionalLocation`: the zone of the nearest priced ancestor, or
the country's default zone while the cart has no place, through the shared `calculateDeliveryCharges`
rule from `../delivery-zones`, waiving the fee on an empty bag.

- **Brand staff can't bag their own brand.** `addItem` and `addItems` (also used by "add this build to bag") call `assertNotAddingOwnBrandProductsToBag` first, so a shopper who is an active member of a brand's workspace gets `403 STAFF_OWN_BRAND_PURCHASE` for early feedback. Checkout re-checks inside its transaction, which is the authoritative gate.
