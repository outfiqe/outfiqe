# brand-products

## Purpose

Lets brand members list products, add new ones, edit core details and adjust stock from the brand workspace.

## Structure

- `api/`: schemas and client for `/products/mine`, `POST /products`, `PATCH /products/:id`, `PATCH /products/:id/stock`, `/product-types/assignable` and `/categories`.
- `schemas/`: `productEditForm.schema.ts` (edit) and `newProductForm.schema.ts` (create: type, categories, size standard, offered sizes with stock).
- `utils/newProduct.utils.ts`: starting form values, one size row per label of the chosen standard, and the create body (only offered sizes, only filled-in details, photos with their asset ids).
- `utils/productEdit.utils.ts`: builds the update body, sending only changed fields, price only with `prices:manage`, and asset ids only for newly uploaded photos.
- `hooks/`: list (search + cursor pagination), mutations, and the product type and category options.
- `components/`: `BrandProductsPage`, `EditProductModal`, `StockModal`, `ProductImagesField`, `NewProductModal`, `NewProductSizesField`.

## Funnel

User-facing flow: Brand > Products, search, press New product (with `products:create`) to pick a type, categories and one of the brand's size standards, choose which sizes to offer with their opening stock, add price, details and photos, and submit it for review. Or search, press Edit or Adjust stock (buttons appear only with `products:edit` / `stock:manage`), save. Without `prices:manage` the price is shown read-only.

Technical flow: photos go through the same upload pipeline as the owner's site. Component -> hook -> `brandProductsApi` -> API -> product service. Stock edits are sent as deltas from the level the member saw.

## Non-obvious rationale

- The server only requires `products:create` to create a product, including its price and opening stock, so the form does not hide those fields from a role without `prices:manage` or `stock:manage`. Editing an existing product's price or stock still needs those permissions.
- Creating a product can be refused for reasons outside the form (no pickup address, missing business details, pending agreements). The server's message is shown in the form.
- Thrift listings, fabric stretch and per-size fit ranges are not part of creation here.

## Follow-ups

- Thrift listing fields, fabric stretch and per-size fit ranges on the new product form.
- Delete a product.
