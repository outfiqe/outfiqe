# brand-products

## Purpose

Lets brand members list products, edit core details and adjust stock from the brand workspace.

## Structure

- `api/`: schemas and client for `/products/mine`, `PATCH /products/:id`, `PATCH /products/:id/stock`.
- `schemas/productEditForm.schema.ts`: form validation.
- `utils/productEdit.utils.ts`: builds the update body, sending only changed fields, price only with `prices:manage`, and asset ids only for newly uploaded photos.
- `hooks/`: list (search + cursor pagination) and mutations.
- `components/`: `BrandProductsPage`, `EditProductModal`, `StockModal`, `ProductImagesField`.

## Funnel

User-facing flow: Brand > Products, search, press Edit or Adjust stock (buttons appear only with `products:edit` / `stock:manage`), save. Without `prices:manage` the price is shown read-only.

Technical flow: component -> hook -> `brandProductsApi` -> API -> product service. Stock edits are sent as deltas from the level the member saw.

## Follow-ups

- Product creation (needs size standards, product types and categories in this app).
- Discounts and size standards.
