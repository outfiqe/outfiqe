# brand-size-standards

## Purpose

The brand's own size scales (for example "Tops, letter sizes"). Every product takes its sizes from one of them.

## Structure

- `api/`: schemas and client for `/size-standards`.
- `constants/`: size and name limits, the starter templates.
- `schemas/sizeStandardForm.schema.ts`: name and size rules, matching the API.
- `utils/sizeStandardEditor.utils.ts`: case-insensitive duplicate checks, reordering, and the size summary.
- `hooks/`: the list query (also used by product creation) and the save and archive mutations.
- `components/`: `BrandSizeStandardsPage`, `SizeStandardCard`, `SizeStandardFormModal`.

## Funnel

User-facing flow: Brand > Size standards lists each standard with its sizes in order. A member with `products:edit` creates one (optionally from a template), reorders or renames its sizes, or archives it after confirming. Members who can only view products see the buttons disabled, with the reason. The product forms in `brand-products` open the same `SizeStandardFormModal` to create a standard and select it (`onSaved`).

Technical flow: component -> hook -> `sizeStandardsApi` -> API. Reading needs `products:view`; create, update and archive need `products:edit`.

## Non-obvious rationale

- Archiving does not change products that already use the standard; it only stops it being picked for new products.
- Per-size fit ranges (height and weight) live on each product, not on the standard, so they are not edited here.
