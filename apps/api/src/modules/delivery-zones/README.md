# delivery-zones

## Purpose

Delivery pricing and delivery-time estimates. Each zone is a pricing tier that belongs to one country and holds:

- the cities it lists, and the locations (from `../locations`) it prices;
- three fees: the standard delivery fee, the order total above which delivery is free, and the
  cash-on-delivery handling fee;
- optionally, the shortest and longest delivery time in working days.

Each country has one default zone. A city must be listed under a zone to be deliverable; the default zone's own cities count like any other zone's.

## Structure

- `delivery-zone.errors.ts` — `deliveryZoneErrors`, the errors this module raises from more than one place.
- `delivery-zone.routes.ts` — `/api/delivery-zones`.
  - Public:
    - `GET /` — every zone, served from the Redis response cache.
    - `GET /cities` — city search.
    - `GET /estimate?city=` — the delivery window for that city.
    - `GET /quote?locationId=&subtotal=&paymentMethod=` — the delivery fee, cash-on-delivery fee, free-delivery threshold and delivery window for one location (rate-limited per IP, not cached because the answer depends on the subtotal).
  - Admin (`platformGuards.ordersRead` / `ordersManage`): `GET /history`, `POST /`,
    `PATCH /:zoneId`, `PATCH /:zoneId/default`, and `DELETE /:zoneId`. Every write reloads the
    public cache straight away (`refreshCacheOnWrite`).
- `delivery-zone.controller.ts` — reads validated input and the admin principal, and sends the
  response.
- `delivery-zone.service.ts` — `deliveryZoneService`:
  - the public list and city search;
  - `findZoneForCity`;
  - the city-based functions `assertCityIsDeliverable`, `isCityListed`, `resolveFeeValuesForCity`, `resolveZoneIdForCity` and `estimateDeliveryWindow`: nothing calls them any more except the estimate endpoint (`GET /estimate?city=`), and they go with the city lists;
  - the location-based functions every caller uses: `resolveZoneForLocation`, `resolveFeeValuesForLocation`, `resolveFeeValuesForOptionalLocation` (no place means the country's default zone, used by `../cart`), `estimateDeliveryWindowForLocation` and `quoteForLocation` (also behind the checkout delivery-coverage quote);
  - create/update/set-default/delete, and the change history.
- `delivery-zone.repository.ts` — `deliveryZoneRepository`: Prisma queries, including the history
  writes.
- `delivery-zone.utils.ts` — the view, fee, delivery-day and history-snapshot mappers, `calculateDeliveryCharges` (the one fee rule), and `pickZoneForLocationChain`. City names
  are normalised with the shared `normalizeCityName` (`#lib/city.utils.js`), which `logistics`
  uses too.
- `delivery-zone.schemas.ts`, `delivery-zone.types.ts` — request validation and shapes.

## Funnel

**User-facing:**

- An admin sets up zones in the admin app. For each zone they list the cities, set the fees and,
  optionally, the delivery days, and they mark one zone per country as the default.
- A shopper's cart and checkout show the delivery fee for the city they enter, the zone's
  free-delivery threshold, and the expected delivery dates.

**Technical:** admin `delivery-zones` feature → `delivery-zone.routes.ts` →
`delivery-zone.controller.ts` → `deliveryZoneService` → `deliveryZoneRepository` → Postgres via
Prisma.

- `../cart/cart.service.ts` and `../orders/checkout/checkout.pricing.ts` call
  `resolveFeeValuesForOptionalLocation(locationId)` / `resolveFeeValuesForLocation(locationId)` and then `calculateDeliveryCharges`, so the free-delivery and cash-on-delivery rule exists once.
- `GET /quote` resolves the location's chain through `locationService.findPlacement`, loads the zone assignments for the whole chain in one query and applies `calculateDeliveryCharges`.
- `../orders/checkout/checkout.fulfilment.ts` calls `estimateDeliveryWindowForLocation` and stores the result
  on the order as its delivery promise.

## Non-obvious rationale

- **Pricing by location, nearest ancestor wins.**
  - A zone prices the locations in `delivery_zone_locations`. A place's rate comes from the zone
    assigned to the closest node on its chain (itself, then municipality, district, province), and
    falls back to the country's default zone when nothing on the chain is priced. A district zone
    therefore covers its municipalities and areas unless one of them has its own zone.
  - A location is in at most one zone (unique `location_id`). A clash is
    `409 LOCATION_ALREADY_PRICED`, mapped from the database constraint. Locations must exist, be
    active and be in the zone's country, otherwise `422 ZONE_LOCATION_NOT_PRICEABLE`.
  - Sending `locationIds` on an update replaces the whole set; leaving it out keeps the current one.
  - Zone views carry `locations: [{ id, level, label }]`; labels come from one batched
    `locationService.describeMany` call. History snapshots carry `locationIds`; older snapshots
    without it stay readable.
- **Transition.** Addresses, carts, checkout, brand pickup locations and applications now carry a
  `locationId`, so the city lists and city-based functions are no longer used by any flow; they remain
  only until a follow-up deletes them. The migration `backfill_delivery_zone_locations` priced every
  municipality whose normalised name matched exactly one listed city of a zone; ambiguous and
  unmatched cities were left for staff to price by hand. Coverage (who delivers where) is still on
  the zones until it moves to the location tree.
- **Zero subtotal.** The cart shows no delivery fee for an empty bag while checkout charges the
  standard fee unless the threshold is zero; `calculateDeliveryCharges` keeps both through
  `waivesDeliveryFeeOnEmptySubtotal`. The quote endpoint follows checkout.

- **Each country has exactly one default zone.**
  - The first zone created in a country becomes its default automatically.
  - The default can't be deleted (`409 DEFAULT_ZONE_UNDELETABLE`); another zone has to be made the
    default first.
  - A city with no zone, or no city at all, still resolves to the default zone's fees and delivery days in `resolveFeeValuesForCity` and `estimateDeliveryWindow`. That is defensive code for the bag before a city is chosen and for stale data; it is not a way to be deliverable.
- **Only listed cities are accepted on writes.**
  - `assertCityIsDeliverable(city, countryCode)` looks the normalised name up in `delivery_zone_cities` by its unique `(countryCode, cityNormalized)` index and throws a `422 VALIDATION_ERROR` whose `details` is a `city` field issue ("We don't deliver to this area yet"), the same shape the request validator produces, so forms show it under the city field.
  - It runs on checkout, `PATCH /cart/city`, saved address create and update (update only when the city is sent), brand application submit (when a city is given) and brand pickup location create and update.
  - Admin-created data (hubs, partners, zone cities) is not checked, and orders already placed keep the city they were placed with.
  - **Rollout:** before deploying, ops must list every deliverable city under a zone, including outside-valley cities under the Default zone (it currently has none). Otherwise shoppers there can't check out or save an address.
- **A city belongs to at most one zone in its country, enforced by the database.**
  - City names are normalised before they're stored and looked up, and a unique constraint on
    `(countryCode, cityNormalized)` backs them.
  - A clash becomes `409 CITY_ALREADY_ASSIGNED` instead of a read-then-write check that could race.
  - The same city name may appear in two different countries.
- **Delivery days are working days in the country's own calendar.**
  - `estimateDeliveryWindow` counts from the day after the order, skips the country's days off
    (Saturday in Nepal), and works in the country's time zone (`COUNTRY_SETTINGS` in
    `#constants/country.constants.js`). An order placed just after midnight in Kathmandu therefore
    counts from the Kathmandu date, not the UTC one.
  - A zone with no delivery days gives no estimate.
  - The E-Commerce Act asks for the delivery timeline to be shown up front, which is why checkout
    saves the estimate on each order.
- **Every change is recorded.** Updating a zone, or moving the default, writes a history row with
  the admin, the old values and the new values in the same transaction as the change. Moving the
  default records both zones.
