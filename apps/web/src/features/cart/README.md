# cart

## Purpose

The shopper's bag: the `/cart` page, and the hooks other features use to add to it (the product page's Add to bag) or read it (checkout).

## Structure

- `components/CartBody.tsx` — the `/cart` page body. It shows a sign-in prompt to a signed-out visitor, `NotAShopperNotice` to a brand owner or staff member, a skeleton while loading, `LoadErrorNotice` ("We couldn't load your bag" + Try again) when the bag request fails, an empty state when the bag is empty or everything in it has sold out, and otherwise the items beside the delivery-place field and summary. A failed load is never shown as an empty bag.
- `components/CartItemRow.tsx` — one item: image, name, size, quantity controls and remove. A sold-out item stays in the list, faded, without quantity controls.
- `components/CartLocationField.tsx` — "Delivering to": a `LocationPicker` (from `features/locations`) that saves the bag's place (`PATCH /cart/location`) and previews that place's delivery fee and free-delivery threshold from `GET /delivery-zones/quote` for the bag's subtotal (`useDeliveryQuote` from `delivery-zones`). A bag with no place is filled once from the shopper's default saved address (`useAddresses`), only when that address has a `locationId` (older addresses saved without one are skipped).
- `components/CartSummary.tsx` — subtotal, discounts, delivery fee and total, the coupon form, and the Checkout link. While the bag has no place it shows delivery as "From Rs. X" (the cheapest zone's standard fee, `summarizeDeliveryFees`) with a hint to choose where to deliver, and the total reads "Total before delivery".
- `components/CouponForm.tsx` — apply or remove a coupon code.
- `api/cartApi.ts`, `api/cartSchemas.ts` — the `/cart` client (`get`, add, update quantity, remove, set location, apply coupon, remove coupon) and the `Cart` shape.
- `hooks/useCart.ts` — the `["cart"]` query, only enabled for a shopper.
- `hooks/useAddToCart.ts`, `useUpdateCartItem.ts`, `useRemoveCartItem.ts`, `useUpdateCartLocation.ts`, `useApplyCoupon.ts`, `useRemoveCoupon.ts` — one mutation each. `useAddToCart` and `useRemoveCartItem` also send the `cart:item_add` / `cart:item_remove` analytics events once the server confirms (see `features/analytics`). The removal reads the item's product from the cart cached before the removal, because the returned cart no longer has it.
- `constants/cart.constants.ts` — `CART_QUERY_KEY`.
- `index.ts` — what other features import (`product-detail` adds to the bag, `checkout` reads it).

## Funnel

**User-facing:** a shopper adds a piece from its product page → opens `/cart` → changes quantities, removes pieces, picks the place they want it delivered to and sees the delivery fee update, applies a coupon → presses Checkout.

**Technical:** each component calls its hook → `cartApi` → `/api/cart/...` (`apps/api/src/modules/cart`). Every cart write returns the whole updated cart, and each mutation's `onSuccess` puts it straight into the `["cart"]` cache with `setQueryData`, so the page updates without a second request. A failed write shows a toast with `getErrorMessage`.

## Non-obvious rationale

**The cart is only fetched for a shopper.** Brand owners, staff and riders can't buy, so `useCart` is disabled for them and `CartBody` shows `NotAShopperNotice` instead of an empty bag that would suggest they can.

**With no place, delivery is a range, not a fee.** The API prices a place-less bag with the default zone's rates, but a shopper in the valley pays less at checkout, so showing that fee as fact (and adding it to the total) was wrong. The summary quotes the lowest standard fee across zones as "From Rs. X" and leaves delivery out of the total (the API's delivery fee is subtracted from its total) until a place is chosen.

**The delivery fee shown next to the place is the server's quote, not a browser guess.** `useDeliveryQuote` asks `GET /delivery-zones/quote?locationId=&subtotal=`; the API works the real fee out again when the order is placed (`apps/api/src/modules/orders/checkout/checkout.pricing.ts`).
