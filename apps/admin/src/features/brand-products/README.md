# brand-products

## Purpose

Lets brand members list, add, edit and delete products, keep their size charts and adjust stock from the brand workspace.

## Structure

- `api/`: `brandProductsApi` is the shared client from `@outfiqe/client` (products, size chart, stock, labels and sale price); `productFormOptionsApi` reads `/product-types/assignable` and `/categories`; `businessDetailsApi` reads the owner's `/brand-compliance/me`.
- `schemas/productForm.schema.ts`: one schema for the new and edit forms, built from the product's saved type and the types that take a size chart.
- `utils/newProduct.utils.ts`: starting form values and the create body.
- `utils/productEdit.utils.ts`: edit form values and the update body, sending only changed fields, price only with `prices:manage`, type and sizes only with `stock:manage`, and asset ids only for newly uploaded photos.
- `utils/productSizes.utils.ts`: size rows for a chosen standard, the sizes sent to the API, and size chart warnings. The range parsing and warning rules live in `@outfiqe/utils`, shared with the web app.
- `hooks/`: list (search + cursor pagination), one product (`useBrandProduct`), which actions the role may take and which dialog is open (`useBrandProductActions`), mutations, the product type and category options, and:
  - `useProductPhotos`: the chosen photos, and their upload when the form is submitted;
  - `useInlineSizeStandard`: creating a size standard from inside a product form and selecting it;
  - `useProductUploadReadiness`: whether something known will make the server refuse a new product.
- `components/`:
  - pages: `BrandProductsPage` (card grid), `BrandProductDetailPage`, and `ProductUploadNotices`;
  - `BrandProductActionModals`: the dialogs below (and the sale dialog from `brand-discounts`) for both pages;
  - dialogs: `NewProductModal`, `EditProductModal`, `SizeChartModal`, `StockModal`, `DeleteProductModal`;
  - fields shared by the new and edit forms: `ProductBasicsFields`, `ProductTypeField`, `ProductAudienceFormField`, `ProductCategoriesField`, `ProductSizesSection` (with `ProductSizesField`), `ProductDisclosureFields`, `ThriftListingFields`, `ProductPhotosField`;
  - size chart warnings: `SizeChartWarnings`. `FitRangeInputs` and `FabricStretchField` come from `@outfiqe/components`.

The cards, the detail layout and the card menu come from `@outfiqe/components`, shared with the main site.

## Funnel

User-facing flow: Brand > Products shows one card per product. Search, open a card for its own page (`/brand/products/<id>`), or:

- Add product (`products:create`): name, price, type, categories, a size standard with the sizes offered and their opening stock, optional size chart, details, secondhand condition and photos, then submit for review. Each photo is cropped square; HEIC photos are converted. A brand with no size standard, or one that needs another, creates it in a second dialog without leaving the form (`products:edit`; others are told whom to ask).
- Before adding: the page warns, and disables Add product, when the brand has no main pickup location in a pickup area or the owner has not sent business details.
- Card menu and detail page: Edit, Size chart (only for types that take one) and Delete (`products:edit`, confirmed by product name), Manage stock (`stock:manage`) and Sale price (`prices:manage`). Changing the type while editing asks for a size standard and new sizes with stock.
- The detail page links to the product on the main site once it is live, and returns to the list after a delete.
- Size standards, in the list header, opens `/brand/size-standards`.
- Products that don't say who they're for (Women, Men or Unisex) raise a notice above the list. "Label products" (`products:edit`) labels up to 50 at once through `PATCH /products/mine/audience`. New products must have an answer; older unlabelled ones can still be edited without one.

Technical flow: component -> hook -> `brandProductsApi` -> API -> product service. Photos are cropped and uploaded on submit, through the same pieces (`@outfiqe/components`) and upload pipeline as the main site. Stock edits are sent as deltas from the level the member saw.

## Non-obvious rationale

- The server only requires `products:create` to create a product, including its price and opening stock, so the new product form does not hide those fields from a role without `prices:manage` or `stock:manage`. Editing an existing product's price, stock or type still needs those permissions.
- A type change replaces the product's sizes, so the form drops the sizes picked so far, and the API refuses it (`SIZES_IN_USE`) once a current size has orders.
- Fit ranges and fabric stretch are sent only for types that take a size chart; the API rejects them for any other type.
- Creating a product can be refused for reasons outside the form (no pickup address, missing business details, pending agreements). The server's message is shown in the form. `PRODUCT_DETAILS_REQUIRED` also marks the empty material and country of origin fields.
- The warnings only repeat rules the server enforces. Pickup locations are read only with `pickup_locations:manage` or `orders:view`, and business details only by the workspace owner, because the server refuses everyone else. A check that fails or isn't allowed shows nothing and leaves Add product enabled.
- The business details page is not part of the workspace yet, so the warning links to the main site's `/compliance`.
- Closing a form while its photos upload creates or changes nothing.
- The size standard dialog is rendered beside the product dialog, not inside its form, and the product dialog ignores close requests while it is open, so Escape closes only the top one.
- Saved photos are sent with a `null` asset id when the photo list changes, because the API does not return the ids of saved photos. The API keeps the asset it already has for that URL.
