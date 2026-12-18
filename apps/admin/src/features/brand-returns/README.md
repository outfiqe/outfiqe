# brand-returns

## Purpose

Parcels and items that come back to the brand through Outfiqe's riders, and the confirmation that the brand received them.

## Structure

- `api/`: schemas and client for `/logistics/brand/returns`.
- `hooks/`: cursor-paginated list and the confirm mutation.
- `utils/brandReturns.utils.ts`: line and status wording, and the rule for when confirmation is due.
- `components/BrandReturnsPage.tsx`: the list with a "Confirm received" action per return.

## Funnel

User-facing flow: Brand > Returns lists what is on its way back. When a rider hands items over, the member taps "Confirm received". Items in good condition go back into stock. A member who is also the buyer sees "You can't handle your own order."

Technical flow: component -> hook -> `brandReturnsApi` -> API. Listing and confirming both require `returns:handle`. Confirming also refreshes the product list because stock changes.

## Non-obvious rationale

- Outfiqe confirms a return on the brand's behalf after 48 hours; those rows read "Received (confirmed automatically)".
