# Checkout

## Purpose

The delivery-details-and-payment-method form that turns a cart (or, since Buy Now, a single item) into an order.

## Structure

- `components/CheckoutBody.tsx` — the page's top-level gate: resolves auth, bounces every signed-in non-`CUSTOMER` account (brand owner, staff, rider) to `<NotAShopperNotice>` (checkout is `CUSTOMER`-only — the server gate is in `apps/api/src/modules/orders`), loads the cart (or a Buy Now payload), and picks which state to render.
- `components/CheckoutForm.tsx` / `CheckoutAddressFields.tsx` / `CheckoutSummary.tsx` / `PaymentMethodField.tsx` — the address + payment form (its name/phone/address/place/landmark fields are `CheckoutAddressFields`, shown for a new address or while editing a saved one; the place is a `LocationPicker` from `features/locations`, held in the form as `location: { locationId, label }`) and its order-summary sidebar. `CheckoutForm` takes the delivery fee, cash-handling fee and estimated delivery window from `coverage.quote`, the server's answer for the chosen place, so the sidebar never works a fee out in the browser. `CheckoutSummary` takes an explicit `deliveryFee` prop for this reason (`null` until the address has been checked; it never reads `cart.deliveryFee` for display) and an optional `couponSlot` node, rendered where the cart path's read-only applied-coupon line would go — Buy Now is the only current user of it (see below).
- `hooks/useCheckoutAnalytics.ts` — the checkout's analytics events (see `features/analytics`).
  - `checkout:checkout_start` fires once when the form opens.
  - `checkout:payment_method_select` fires when the shopper picks a method. The automatic switch
    away from COD when it isn't available doesn't count as a choice.
  - `checkout:order_submit` fires when Place order is pressed, before the request. The server's
    own `checkout:order_place` confirms the order exists, so the gap between the two shows orders
    lost after the button press.

  `CheckoutForm` calls the functions it returns.

- `components/BuyNowCouponForm.tsx` — the coupon apply/remove UI for the Buy Now path, since it has no cart page to have applied one on beforehand.
- `api/checkoutApi.ts` / `checkoutSchemas.ts` — `POST /orders/checkout` and its request/response shapes, plus `previewBuyNowCoupon` (`POST /coupons/preview-buy-now`).
- `hooks/useCheckout.ts` — the submit mutation.
- `hooks/useBuyNowCouponPreview.ts` — the Buy Now coupon-preview mutation `BuyNowCouponForm` calls.
- `hooks/useBuyNowPayload.ts` / `utils/buyNowStorage.ts` / `utils/buildBuyNowCart.ts` — the Buy Now path (see below).

## Funnel

**User-facing**: pick a saved address (or fill a new one), pick a payment method, submit. COD lands straight on the order confirmation page; eSewa/Khalti redirect to the gateway first.

**Cash on delivery can be unavailable** for two reasons, and `PaymentMethodField` shows the one that applies under the greyed-out option (`codUnavailableReason`, worded in `constants/checkout.constants.ts`): the applied coupon is prepaid-only, or the buyer refused 2 deliveries in the last year (by this account or the phone typed in the form). The refusal check is `useCodEligibility` → `checkoutApi.getCodEligibility` → `GET /logistics/cod-eligibility?phone=`, debounced while the phone is typed. If that check fails the option stays on; the API refuses a blocked COD checkout anyway (`COD_UNAVAILABLE_REFUSALS`).

**Payment stays locked until Outfiqe can deliver to the address.** Outfiqe delivers every order.
Until a place is chosen, the payment options and the order button are disabled, with "Add a
delivery address to choose how to pay."

Once a place is chosen, the form checks it straight away (it is a selection, not typing, so there
is no debounce): `useDeliveryCoverage` → `checkoutApi.getDeliveryCoverage` →
`GET /orders/checkout/delivery-coverage?locationId=&buyNowProductId=&buyNowQty=`.
`utils/describeDeliveryAvailability.ts` turns the answer into what the form shows:

- "We don't deliver to <place> yet. Choose another delivery address." when the whole area is not
  served (`isAreaServed` is false), with payment kept locked;
- a banner naming the brands it can't deliver to that place when the area is served but some
  brands in the bag are not deliverable there, with payment kept locked;
- or cash on delivery greyed out ("Not available for this address yet") when no partner there
  collects cash.

If the check itself fails, payment stays open, because the API refuses an undeliverable order
anyway (`DELIVERY_UNAVAILABLE`, `COD_UNAVAILABLE_AREA`).

**Technical**: `CheckoutBody` reads either the persisted cart (`useCart`) or a Buy Now payload, builds a `Cart`-shaped object either way, and hands it to `CheckoutForm`, which reads the fees from the delivery-coverage quote for the form's own `location` field and submits via `useCheckout` → `checkoutApi.submit` → `POST /orders/checkout` (see `apps/api/src/modules/orders/README.md`).

## Khalti is hidden unless its switch is on

`utils/listCheckoutPaymentMethods.ts` leaves Khalti out while the `khalti_payments` feature switch is off. The API refuses it too, see the payments module README.

## Buy Now bypasses the cart entirely

`ProductDetail.tsx`'s Buy Now button calls `saveBuyNowPayload` (a `sessionStorage` write, not a cart mutation) with everything needed to render an order summary, then navigates to `/checkout?buyNow=1`. `CheckoutBody` reads that flag via `useSearchParams` and, when set, skips `useCart()` entirely — `useBuyNowPayload` reads the stored payload post-mount (inside an effect, not during render, so the client-only `sessionStorage` read can't cause a hydration mismatch against the server-rendered HTML) and `buildBuyNowCart` turns it into the same `Cart` shape the normal flow uses. It always sets `deliveryFee: 0` on that object — delivery-fee resolution isn't a Buy Now concern at all, it's `CheckoutForm`'s job for both paths alike (see Structure above), so a Buy Now cart's own `locationId` and `city` are always `null` and its `deliveryFee` field is never read for display. `CheckoutForm` is otherwise unchanged by any of this — it only ever consumes a `Cart`, never knows which source it came from — except that on submit it also passes `{ productId, sizeId, qty }` through as `buyNow` in the request body, and clears the stored payload once the order is placed.

This is deliberate: the shopper's persisted cart is never read or written by a Buy Now purchase, so it can't pick up an unwanted item or lose one, and checking out shows only the one item being bought — not whatever else happens to be sitting in the cart.

**Buy Now has its own coupon UI because it has no cart page to apply one on.** `BuyNowCouponForm` (rendered via `CheckoutSummary`'s `couponSlot`, so it sits with the order summary rather than the address/payment column) calls `useBuyNowCouponPreview` → `POST /coupons/preview-buy-now` to validate a code against the single Buy Now line before the shopper commits, and `CheckoutBody` holds the resulting preview in state, feeding it into `buildBuyNowCart` (which subtracts `discountAmount` from `total`) and into `CheckoutForm`'s submit call as `couponCode`. `CheckoutForm` evaluates the free-delivery threshold against `cart.subtotal`, which is always the pre-coupon amount on both paths, matching the backend's own order of operations. The preview is a convenience, not the source of truth — `checkoutOnce` revalidates the code from scratch server-side, same as the cart path's apply-then-checkout double validation (`apps/api/src/modules/coupons/README.md`).

## Saved addresses are a front-end pre-fill, nothing more

When the shopper has saved addresses (`apps/web/src/features/addresses`), `CheckoutForm` shows a
`SavedAddressPicker` and, on mount, pre-selects the default and `form.reset`s the five delivery
fields from it. A saved address stored before places existed has no `locationId`: it is selected
with its fields unhidden and the place left empty, so the shopper must choose a place before the
order can be placed. Picking another saved address re-fills them; "Edit these details for this order"
just unhides the inputs (it never writes back to the saved address); "Use a new address" clears
them and offers a "Save this address for next time" checkbox that fires `useCreateAddress` after
the order is placed (best-effort — a failed save toasts but doesn't fail the completed order).
`POST /orders/checkout` receives the `fullName/phone/address/locationId/landmark` snapshot
(`utils/toCheckoutRequestBody.ts` swaps the form's `location` for its id), never a
`savedAddressId`. The address book is a convenience layer; the order
still owns its own copy of the address (see `apps/api/src/modules/orders/README.md`).

## Non-obvious rationale

**One checkout attempt keeps one idempotency key.** `CheckoutForm` creates the key once, not per tap, and the API replays a finished request with the same key instead of running it again. A double tap, a retry after a lost response, or a retry after a failed payment start therefore reuse the same order. `isPlacingOrder` also ignores extra taps while a request is in flight, so a double tap doesn't surface the API's "already being processed" error.

**Every client-generated id in this feature goes through `@outfiqe/utils`' `generateUuid`, never `crypto.randomUUID()` directly.** `randomUUID` requires a secure context, which isn't guaranteed for every way this app gets opened (a LAN IP over plain HTTP during on-device testing, for one) — calling it directly once threw a bare `TypeError` before the checkout request was even built, surfacing only as a generic "Something went wrong" toast with nothing in the server logs to explain it. `generateUuid` falls back to `crypto.getRandomValues` (no such restriction) to hand-build the id instead.

**Checkout refuses to submit while offline, and the two mutations involved are set to
`networkMode: "always"` rather than the library default.** TanStack Query's default
`networkMode: "online"` does not fail a mutation started while offline — it silently pauses it and
fires it automatically the moment the connection returns, however long that takes. For a like or a
follow that is exactly the behaviour we want (see `apps/web/src/features/pwa/README.md`'s "saving
actions made while offline"), but for placing an order or initiating a payment it is dangerous: a
shopper could submit, walk away, and have the order or payment attempt go through minutes later
against a price or stock level that no longer matches what they saw, with no chance to reconsider.
`networkMode: "always"` makes `useCheckout`/`useInitiatePayment` attempt the request immediately
regardless of connectivity, so a genuinely offline attempt fails fast with a normal network error
instead of queueing invisibly. `CheckoutForm` also checks the connection itself before ever calling
either mutation, and `CheckoutSummary` disables the button and explains why — the mutation setting
is the backstop for a submission that starts online and drops mid-flight, not the primary defence.
