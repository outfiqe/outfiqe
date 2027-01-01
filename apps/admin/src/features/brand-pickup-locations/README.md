# brand-pickup-locations

## Purpose

The addresses where Outfiqe riders collect a brand's orders, and which one is the main one.

## Structure

- `api/pickupLocationsApi.ts`: this app's copy of `createPickupLocationsApi` from `@outfiqe/client`, which also holds the schemas, form rules and map pin parsing.
- `hooks/usePickupLocations.ts`: the list query. Saving, making main and removing come from `@outfiqe/hooks`.
- `utils/pickupPlace.utils.ts`: turns the location tree's selection into the one place the form holds, and back.
- `components/`: `BrandPickupLocationsPage` and `PickupLocationFormModal`, which adds the location tree to the shared `BrandPickupLocationFormModal`. The card is `BrandPickupLocationCard`. Both come from `@outfiqe/components` and are also used by the brand account on the main site.

## Funnel

User-facing flow: Brand > Pickup locations lists every address with its contact, map pin and whether Outfiqe collects there. A member adds or edits a location, makes one main, or removes one.

Technical flow: component -> hook -> `pickupLocationsApi` -> API. Changes require `pickup_locations:manage`. A person who is also the buyer is never blocked here; these actions do not touch orders.

## Non-obvious rationale

- The place is picked from the shared location tree, limited to one selection. The server decides whether Outfiqe collects in that area (`isCoveredByOutfiqePickup`).
- The list endpoint accepts either `pickup_locations:manage` or `orders:view`, because order handlers need to see where parcels are picked up from.
