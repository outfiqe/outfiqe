# brand-products

## Purpose

Lets brand members list, add, edit and delete products, keep their size charts and adjust stock from the brand workspace.

## Structure

- `api/`: schemas and client for `/products/mine`, `POST /products`, `PATCH` and `DELETE /products/:id`, `PUT /products/:id/size-chart`, `PATCH /products/:id/stock`, `/product-types/assignable` and `/categories`.
- `schemas/productForm.schema.ts`: one schema for the new and edit forms, built from the product's saved type and the types that take a size chart.
- `utils/newProduct.utils.ts`: starting form values and the create body.
- `utils/productEdit.utils.ts`: edit form values and the update body, sending only changed fields, price only with `prices:manage`, type and sizes only with `stock:manage`, and asset ids only for newly uploaded photos.
- `utils/productSizes.utils.ts`: size rows for a chosen standard, the sizes sent to the API, and size chart warnings. The range parsing and warning rules live in `@outfiqe/utils`, shared with the web app.
- `hooks/`: list (search + cursor pagination), mutations, and the product type and category options.
- `components/`:
  - page and row actions: `BrandProductsPage`, `ProductRowActions`;
  - dialogs: `NewProductModal`, `EditProductModal`, `SizeChartModal`, `StockModal`, `DeleteProductModal`;
  - fields shared by the new and edit forms: `ProductBasicsFields`, `ProductTypeField`, `ProductCategoriesField`, `ProductSizesSection` (with `ProductSizesField`), `ProductDisclosureFields`, `ThriftListingFields`, `ProductImagesField`;
  - size chart pieces: `FitRangeInputs`, `FabricStretchField`, `SizeChartWarnings`.

On a phone the product list shows one card per product, with Edit and the more-actions menu at the bottom (`Table`'s `stackOnMobile`).

## Funnel

User-facing flow: Brand > Products, search, then:

- New product (`products:create`): name, price, type, categories, a size standard with the sizes offered and their opening stock, optional size chart, details, secondhand condition and photos, then submit for review.
- Edit (`products:edit`): the same details. Changing the type asks for a size standard and new sizes with stock.
- More actions: Adjust stock (`stock:manage`), Size chart (`products:edit`, only for types that take one) and Delete (`products:edit`, confirmed by product name).

Technical flow: component -> hook -> `brandProductsApi` -> API -> product service. Photos go through the same upload pipeline as the owner's site. Stock edits are sent as deltas from the level the member saw.

## Non-obvious rationale

- The server only requires `products:create` to create a product, including its price and opening stock, so the new product form does not hide those fields from a role without `prices:manage` or `stock:manage`. Editing an existing product's price, stock or type still needs those permissions.
- A type change replaces the product's sizes, so the form drops the sizes picked so far, and the API refuses it (`SIZES_IN_USE`) once a current size has orders.
- Fit ranges and fabric stretch are sent only for types that take a size chart; the API rejects them for any other type.
- Creating a product can be refused for reasons outside the form (no pickup address, missing business details, pending agreements). The server's message is shown in the form. `PRODUCT_DETAILS_REQUIRED` also marks the empty material and country of origin fields.
