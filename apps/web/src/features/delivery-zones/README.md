# delivery-zones

## Purpose

The delivery-fee preview shared by the bag and checkout: what delivery costs in each zone, and what it costs (and when it arrives) for the place a shopper chose. Choosing the place itself lives in `features/locations`.

## Structure

- `api/deliveryZoneApi.ts`, `api/deliveryZoneSchemas.ts` — the zone list (`GET /delivery-zones`) and the per-place quote (`GET /delivery-zones/quote?locationId=&subtotal=`), and their shapes (`DeliveryZone`, `DeliveryQuote`, `DeliveryEstimate`).
- `hooks/useDeliveryZones.ts` — every zone with its fees, cached for a while since zones rarely change. Used for the bag's "From Rs. X" line before a place is chosen.
- `hooks/useDeliveryQuote.ts` — the quote for a chosen place and subtotal; does nothing until there is a place. Used by the bag's delivering-to field.
- `utils/summarizeDeliveryFees.ts` — the cheapest standard fee across zones and the free-delivery amount every zone shares; used by the product page and the bag summary.
- `utils/formatDeliveryWindow.ts` — formats an estimated delivery window (`{ from, by }` calendar dates) as "Fri, Oct 16 – Sun, Oct 18". The dates are already worked out in the country's working calendar by the API; the browser only formats them.
- `index.ts` — what `cart`, `checkout` and `product-detail` import.

## Funnel

**User-facing:** a shopper chooses where to deliver in the bag or at checkout → sees the delivery fee for that place and how much more they need to spend for free delivery. Before a place is chosen the bag shows "From Rs. X", the cheapest zone's fee.

**Technical:** the bag's `CartLocationField` → `useDeliveryQuote` → `deliveryZoneApi.quote` → `GET /api/delivery-zones/quote` (`apps/api/src/modules/delivery-zones`). Checkout does not use this feature's quote: it reads the fee, cash-handling fee and estimated window from the `quote` inside the delivery-coverage answer (`features/checkout`), so one request decides both whether Outfiqe can deliver and what it costs. The bag's pre-place line reads `useDeliveryZones` → `GET /api/delivery-zones` and `summarizeDeliveryFees`.

## Non-obvious rationale

**The fee is the server's, not a browser guess.** An earlier version matched a typed city against the zone list in the browser. Places are now a tree (province, district, municipality, area) and a zone covers places by their position in it, which the browser does not know, so the API resolves the zone and returns the fee. The API still works the real fee out again when the order is placed (`apps/api/src/modules/orders/checkout/checkout.pricing.ts`), so a stale quote can't change what a shopper is charged.
