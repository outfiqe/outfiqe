# brand-size-standards

## Purpose

The brand's own size scales (for example "Tops, letter sizes"). Every product takes its sizes from one of them.

## Structure

- `api/sizeStandardsApi.ts`: this app's copy of `createSizeStandardsApi` from `@outfiqe/client`, which also holds the schemas, limits, form rules and starter templates.
- `hooks/useSizeStandards.ts`: the list query (also used by product creation). Saving and archiving come from `@outfiqe/hooks`.
- `components/`: `BrandSizeStandardsPage`; `SizeStandardCard`, which adds the archive confirmation to the shared `BrandSizeStandardCard`; `SizeStandardFormModal`, which passes this app's API and error wording to the shared `BrandSizeStandardFormModal`. Both shared pieces are in `@outfiqe/components`, also used by the brand account on the main site.

## Funnel

User-facing flow: Brand > Size standards lists each standard with its sizes in order. A member with `products:edit` creates one (optionally from a template), reorders or renames its sizes, or archives it after confirming. Members who can only view products see the buttons disabled, with the reason. The product forms in `brand-products` open the same `SizeStandardFormModal` to create a standard and select it (`onSaved`).

Technical flow: component -> hook -> `sizeStandardsApi` -> API. Reading needs `products:view`; create, update and archive need `products:edit`.

## Non-obvious rationale

- Archiving does not change products that already use the standard; it only stops it being picked for new products.
- Per-size fit ranges (height and weight) live on each product, not on the standard, so they are not edited here.
