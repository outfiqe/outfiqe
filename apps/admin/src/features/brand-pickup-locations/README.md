# brand-pickup-locations

## Purpose

The addresses where Outfiqe riders collect a brand's orders, and which one is the main one.

## Structure

- `api/`: schemas and client for `/logistics/brand/pickup-locations`.
- `hooks/`: the list query and the save, make-main and remove mutations.
- `schemas/pickupLocationForm.schema.ts`: the add/edit form rules.
- `utils/pickupLocationForm.utils.ts`: map pin parsing and the mapping between the form and the API body.
- `components/`: `BrandPickupLocationsPage` and `PickupLocationFormModal`. The card is `BrandPickupLocationCard` from `@outfiqe/components`.

## Funnel

User-facing flow: Brand > Pickup locations lists every address with its contact, map pin and whether Outfiqe collects there. A member adds or edits a location, makes one main, or removes one.

Technical flow: component -> hook -> `pickupLocationsApi` -> API. Changes require `pickup_locations:manage`. A person who is also the buyer is never blocked here; these actions do not touch orders.

## Non-obvious rationale

- The place is picked from the shared location tree, limited to one selection. The server decides whether Outfiqe collects in that area (`isCoveredByOutfiqePickup`).
- The list endpoint accepts either `pickup_locations:manage` or `orders:view`, because order handlers need to see where parcels are picked up from.
