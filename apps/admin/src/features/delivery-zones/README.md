# delivery-zones

## Purpose

Lets the team set delivery pricing by place: each zone lists the places it prices (any level of the location tree: province, district, municipality or area), a standard delivery fee, a free-delivery threshold and a cash-on-delivery fee. A place is priced by the zone that lists it, or by the nearest listed place above it (a district covers its municipalities); anything no zone lists uses the default zone. Zones only set prices; they no longer decide where Outfiqe delivers.

## Structure

- `api/deliveryZonesApi.ts` — list, create, update, make default and delete zones (`/delivery-zones`), plus the change history (`GET /delivery-zones/history`).
- `api/deliveryZonesSchemas.ts` — Zod schemas for a zone (with its described `locations`; the legacy `cities` list is still parsed, defaulting to empty, for the logistics screens that have not moved off it yet) and a history page.
- `components/DeliveryZonesPage.tsx` — the page shell.
- `components/DeliveryZonesSection.tsx` — the zone list with its create, edit, make-default and delete actions.
- The zone form picks places with `LocationTreePicker` from `features/locations` (stored as `locationIds`). Places already listed by another zone are disabled in the picker, so the common `409 LOCATION_ALREADY_PRICED` clash is avoided up front; if the server still rejects a pick (that error, or `422 ZONE_LOCATION_NOT_PRICEABLE`) its message shows in the form banner.
- `components/DeliveryZoneHistorySection.tsx` — who changed which zone, and from what to what.
- `hooks/useDeliveryZoneHistory.ts` — the paged history query.
- `schemas/zoneForm.schema.ts` — validation for the zone form (unit-tested beside it); the form holds `{ id, label }` places and the submit maps them to `locationIds`. The optional shortest and longest delivery days (working days) must be filled in together, with the shortest no more than the longest.
- `utils/formatDeliveryDays.ts` — the delivery-days text on each zone card.
- `utils/deliveryZonesCacheUpdate.ts` — the zone list's query key and the helpers that update the cached list in place after a write (add or replace a zone, move the default, remove a zone).

## Setting a default zone

`setDefault` turns `isDefault` off on the zone that held it before, so `applyDefaultZoneInCache` updates both zones. Upserting only the returned zone would leave the old default stale until the next refetch.

## Funnel

**User-facing:** an admin opens Delivery zones, adds a zone with its places and fees, and can mark it as the default. Shoppers' carts and checkout show the fee for the place they choose.

**Technical:** `routes/_authenticated.delivery-zones.tsx` → `components/DeliveryZonesPage.tsx` → `components/DeliveryZonesSection.tsx` → `api/deliveryZonesApi.ts` → `apiClient` → `/api/delivery-zones` in `apps/api/src/modules/delivery-zones` (see its README for the single-default-zone rule).
