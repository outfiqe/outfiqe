# Products — inventory

## Purpose

The product catalogue: brands list, edit, discount and restock products; the admin team approves them; shoppers browse, search and filter them with real social proof (who wore it, how many sold, ratings).

## Structure

- `product.errors.ts` — `productErrors`, the errors this module raises from more than one place.
- `product.routes.ts`, `product.controller.ts` — the HTTP layer for brand, admin and public endpoints.
- `product.service.ts` — `productService`, the only object the controller and other modules import. Holds `create`, `update` (both resolve sizes from the brand's size standard and refuse fit data for types without charts), `updateSizeChart`, `delete` and `listMine` (a brand's own products) and spreads in every topic service below.
- `product.repository.ts` — `productRepository`: product create/update/approve/reject/soft-delete, `updateSizeChart`, lookups by id, a brand's own list and the admin review list (with each size's fit range). Spreads in every topic repository below, and re-exports `DbClient`.
- `product.query-helpers.ts` — the Prisma include and stock helpers several topics share: `withActiveDiscount` (also used by `../outfits` and `../sale`), `withBrandAndCategories` (sizes carry their fit-range columns), `withTotalStock`, and `withTotalStockAndSizes` / `toWithTotalStockAndSizes` (sizes mapped to `{ id, label, stock, fitRange }`).
- `product.guards.ts` — `requireOwnedProduct`, the brand-ownership check every write path uses,
  and `assertBusinessDetailsProvided`, the check before a new product.
- `product.utils.ts`, `product.constants.ts`, `product.types.ts`, `product.schemas.ts` — mappers, named values, shapes and request validation.
- `product.jobs.ts` — the nightly inventory-ledger reconciliation.
- `audience/` — the Women/Men/Unisex label: `audience.service.ts` (the brand's unlabelled count and bulk labelling, and staff labelling of one product) and `audience.repository.ts` (row locks and brand-scoped writes).
- `catalog/` — public browsing: `catalog.service.ts` (`productCatalogService`: listing with filters and sort, search, `autocomplete`, the trending/sale/new-arrival rails, brand storefronts, the product page with its size chart, `listFitting` for `GET /products/fits`, batched `isSaved` flags) and `catalog.repository.ts` (`productCatalogRepository`: the public filters including the fit-range condition, the thrift sold-out exclusion, per-page sales stats).
- `discounts/` — brand-funded discounts: `discount.service.ts` (set/update/remove with the discount ceiling, each recorded in the brand activity log in the same transaction) and `discount.repository.ts`.
- `product.activity.ts` — writes the brand activity entries for create, update (price change is its own entry), delete and size-chart changes, inside the caller's transaction. The discount and stock services write theirs the same way (see `../brand-activity/README.md`).
- `inventory/` — stock: `inventory.service.ts` (`decrementStockForItems`/`restoreStockForItems` for orders, `adjustStock` for brands, and the ledger writes) and `inventory.repository.ts`.
- `review/` — admin moderation: `review.service.ts` (`listForReview`, `approve`, `reject`, and the brand notification). The controller writes a platform audit entry for each approval and rejection.
- `social-proof/` — `social-proof.service.ts` and `social-proof.repository.ts`: the worn-by count, "seen on creators", and the rating summary.

Topic integration tests sit in their topic folder (`catalog/`, `discounts/`, `inventory/`); the thrift and image-asset tests cover create, update and listing together, so they stay at the root.

## Funnel

**User-facing:** a brand adds a product with sizes, images and stock; the admin team approves it; shoppers find it by browsing, searching or filtering, see who has worn it and how many sold, and buy it. The brand can restock, discount, edit or delete it at any time.

**Technical:** brand writes (create, update, size chart, stock, delete, discounts) take a `BrandActor` from `buildBrandActor(req, res)` and record who changed what, in the same transaction as the change. `product.routes.ts` → `product.controller.ts` → `productService` (or the topic service it spreads in) → `productRepository` (or a topic repository) → Postgres via Prisma, with Redis and an in-process LRU caching autocomplete. `../orders` calls `decrementStockForItems`/`restoreStockForItems` inside its own checkout and cancellation transactions.

## A brand adds its business details before it uploads

`productService.create` refuses with `403 BUSINESS_DETAILS_REQUIRED` while the brand has no
business details (`BrandVerification`, see `../brand-compliance`) or they were sent back
(`REJECTED`). `SUBMITTED` and `VERIFIED` details are enough. The check applies only while the
selling requirements are switched on (`sellingHoldService.isEnforced`), like the disclosure fields,
so brands already selling are not locked out when the feature ships. `assertBusinessDetailsProvided` (`product.guards.ts`)
is the check. It covers only adding a product: viewing, editing, stock, discounts and delete do not
ask for business details. `productService.create` is the one path that creates a brand product.

## A brand needs a pickup address Outfiqe collects from before it uploads

`productService.create` refuses with `409 PICKUP_ADDRESS_REQUIRED` until the brand's main pickup
location's place (`locationId`) is in a hub's pickup area (`logisticsPickupCoverage.isBrandPickupCovered`, which asks `logisticsLocationCoverage.findPickupHubForLocation`). A default pickup location with no `locationId` is not covered. Outfiqe
picks up and delivers every order. A product listed from somewhere no hub reaches could be
bought and then never collected. Products have no draft state, so the check is on upload.
Editing an existing product isn't blocked. The pickup-location rules in the logistics README keep
the main address covered while products are listed. `productRepository.hasListedProducts`
answers that for them.

## The owner is told about steep staff price cuts

`product.price-alert.ts` publishes `BRAND_STAFF_PRICE_DROPPED` after a price edit (`update`) or a
discount write (`setDiscount`, `updateDiscount`) when the shopper price ends up more than
`STAFF_PRICE_DROP_ALERT_RATIO` (30%) below the price it came from. For a discount the comparison
is list price against the discounted price. The notifications module turns the event into a
`BRAND_STAFF_PRICE_DROP` notification for the brand owner. The check runs for every actor and the
notifications consumer drops it when the actor is the owner, so owners' own changes never alert.
`eventBus.publish` is fail-open, so an alert problem never fails the price change.

## Agreements before changing a product

Create, update, size chart, stock and discount writes run `requireAcceptedPolicies` for the user
and brand documents (`../policies`). Reading, deleting a product and removing a discount are not
gated.

## Stock decrement is atomic, not check-then-write

`decrementStock` runs a single conditional `UPDATE ... WHERE stock >= qty`. Postgres's row lock on that statement is the only correctness mechanism — there's no separate `SELECT` beforehand, so two concurrent buyers of the last unit can't both pass a check and then both write. Verified under real concurrent load: 20 parallel requests against a size with 12 in stock resolved to exactly 12 successes, 0 oversold.

`decrementStock`/`restoreStock` take a `DbClient` (either the default `prisma` client or a `Prisma.TransactionClient`) so a caller building a larger atomic operation — order creation, in particular — can pass its own `$transaction` handle and get the stock write composed into that same transaction.

`decrementStockForItems`/`restoreStockForItems` (in `inventory/inventory.service.ts`) process multi-item lines sorted by `sizeId`. This isn't cosmetic: two transactions that lock the same set of `ProductSize` rows in different orders can deadlock under Postgres; sorting first guarantees every caller acquires locks in the same order.

`decrementStockForItems` is all-or-nothing: if any line is short, the lines it already decremented are restored inside the same transaction and no ledger movement is recorded, so the caller gets back the insufficient `sizeId`s with no stock left reserved. A caller that rolls its whole transaction back on an insufficient line (checkout does, via `ITEMS_UNAVAILABLE`) sees no difference, but a caller that commits the failure instead (online-payment settlement flags `needsManualRefund` rather than rolling back) must not leak the units from its other lines — see `payments/README.md`.

## Inventory ledger — every stock change is written down

`InventoryLedgerEntry` is an append-only record of every change to `ProductSize.stock`: the size, the change (`delta`), what kind of change it was (`InventoryMovementKind`) and what caused it (`sourceType` + `sourceId`). Summing a size's entries always gives its current stock, so we can explain any stock number after the fact.

**Written in the same transaction as the stock change, never after.** `decrementStockForItems`/`restoreStockForItems` take the caller's transaction and a `StockMovement` (kind + source), and `recordStockChanges` in `inventory/inventory.service.ts` writes the ledger rows and a `stock.changed` outbox event (`#outbox/*`) inside that transaction. If the stock update rolls back, so do its ledger rows and its event. The callers are:

| What happened                                                     | Kind               | Source                                     |
| ----------------------------------------------------------------- | ------------------ | ------------------------------------------ |
| A brand creates a product, or changes its type and gets new sizes | `SIZE_CREATED`     | `PRODUCT_SIZE`, the product id             |
| A COD checkout, or a wallet payment settling                      | `ORDER_COMMIT`     | `ORDER`, the order id                      |
| An order is cancelled after its stock was taken                   | `ORDER_RESTORE`    | `ORDER`, the order id                      |
| A brand restocks or corrects stock                                | `BRAND_ADJUSTMENT` | `BRAND_ADJUSTMENT`, a fresh id per request |
| Stock that existed before the ledger did                          | `OPENING_BALANCE`  | `PRODUCT_SIZE`, the size id                |

**The same movement can never be applied twice.** `(sourceType, sourceId, kind, sizeId)` is unique, so replaying the same sale for the same order fails the whole transaction, stock update included. That is also why `decrementStockForItems`/`restoreStockForItems` merge repeated lines for one size into a single line first (`mergeStockLinesBySize`), and why `adjustStockSchema` refuses a request that names the same size twice.

**Stock can't go below zero, whatever writes it.** The `product_sizes_stock_non_negative` CHECK constraint is the last safety net behind the conditional `decrementStock`. It was added `NOT VALID` and then validated, so it didn't hold a long lock on `product_sizes`. Prisma doesn't model CHECK constraints or partial indexes, and a `prisma migrate diff` against the live database confirmed it doesn't propose dropping either.

**No foreign key from the ledger to `product_sizes`, on purpose.** Changing a product's type deletes its old sizes (see "Editing a product's type replaces its sizes" below). A foreign key would either block that for every size (they all have ledger rows) or cascade and erase their history. The ledger keeps a plain `sizeId` instead. A removed size gets no "removed" entry, because deleting a size that never sold is a catalog change, not goods leaving the warehouse. Reconciliation only checks sizes that still exist.

**Nightly reconciliation.** `runInventoryLedgerReconciliation` (`product.jobs.ts`, every 24 hours from `src/jobs/scheduled-jobs.ts`) first gives an `OPENING_BALANCE` to any size with no ledger history at all. Only seed scripts and test fixtures create sizes that way; every app path writes the ledger. That step is logged as a warning. It then compares every tracked size's stock with its ledger total and alerts Sentry about any size that doesn't match.

## Low stock is computed, not stored

`Product.lowStock` and `ProductSize.inStock` are still columns in the schema and `create` still writes a best-effort `inStock` at creation time, but the `products` module no longer reads either column for anything customer-facing. Instead, `totalStock` is summed live from `ProductSize.stock` at query time, and `lowStock`/`inStock` are derived from that (`isLowStock`, `stock > 0`). A stored flag can drift from the real stock count; a live sum can't.

`toPublicProduct` still accepts a plain `ProductWithBrand` without `totalStock` — two other modules (`collections`, `wishlist`) construct their own product data and call this mapper without fetching stock. Rather than force that fetch onto unrelated modules, `toPublicProduct` falls back to the legacy `product.lowStock` column when `totalStock` isn't supplied. Those call sites will show live-computed low stock once they're migrated to select it too — not yet done. (`creator-looks` used to be a third caller here, but no longer calls `toPublicProduct` at all — `GET /creator-looks` now returns full look posts instead of bare products; see that module's README.)

## Card social proof is real, computed per page — not stored, not stubbed

`PublicProduct.creatorBuyerCount` / `.unitsSold` back the "Worn by N creators · X bought" line on the product card. Both used to be client-side fakes — a deterministic hash of the product's `id` fed into a lookup table, changing every time the ID changed but never reflecting anything real. They're computed from actual `OrderItem`/`Order` rows now:

- `creatorBuyerCount` — distinct creators (`User.isCreator` + `creatorStatus: APPROVED`) who have an order containing this product. Deliberately **not** the same signal as `Product.wornByCount` (which counts creators who _tagged_ the product in a look — see `creator-looks/README.md`). A card showing "worn by" should mean the creator actually bought and owns the piece, not just referenced it in a post; the product detail page's own `wornByCount`/`seenOnCreators` (tag-based) is untouched and still correct for its purpose there.
- `unitsSold` — total `qty` across all matching order items, not a distinct-order count.
- Both exclude cancelled orders and unsettled/failed/refunded payment states (`fulfilmentStatus != CANCELLED`, `paymentStatus IN (PAID, DUE)`) — an order that never actually completed doesn't count as a sale.

`getSalesStatsByProductIds` computes this with one raw SQL query per page (`listPublic`, `listTrending`, `listNewArrivals` each call it once via `withSalesStats`, batched over that page's product IDs), not a stored column and not a per-card `WHERE productId = ?` — the same "batch the whole page, one round trip" shape `withTotalStock` already uses for stock, just needing raw SQL here because `creatorBuyerCount` is `COUNT(DISTINCT order.userId)` filtered on a condition from a second joined table (`User`), which Prisma's `groupBy` can't express since it only aggregates fields native to the model being grouped (`OrderItem`). `listPublicByBrand` and `getPublicDetail` weren't touched: the former reuses `listPublic` and inherits this for free, the latter already has its own correct, tag-based `wornByCount` and doesn't need the purchase-based version.

## Both the trending rail and `sort=trending` are real-scored now

`productService.listTrending()` (backing the homepage rail, `GET /products/trending`) asks `../trending` (`trendingService.getTrendingProductIds`) for a real, activity-scored ranking — purchases/cart-adds/saves/creator-tags/tag-clicks, decayed and weighted, refreshed every 30 minutes — instead of `orderBy: reviewedAt desc`. See `../trending/README.md` for the full pipeline. `productRepository.listTrending()` (the old `reviewedAt desc` query) is kept, deliberately, as the cold-start fallback for when nothing has scored activity yet.

The paginated `sort=trending` option on `GET /products` (the "see more" trending page) reuses the same score, but can't reuse `getTrendingProductIds` directly — that method returns a short, diversity-capped, rotating list sized for a homepage rail (`DIVERSE_POOL_LIMIT`, 30 items), not something to page through. Instead it calls `trendingService.listTrendingProductIds({ cursor, limit })`, which paginates over the **full**, undiversified, score-sorted candidate list via the same snapshot-cache-plus-offset-cursor pattern `creator-looks` already uses for its own trending feed tab (`getTrendingSnapshot`/`buildTrendingSnapshot`/`listTrendingIds` in `creator-looks/creator-look.repository.ts`) — a per-session ID list cached in Redis, paged by cursor-encoded `{ sessionId, offset }`, so the ranking stays stable across a browsing session even though the underlying score isn't a plain sortable column. `encodeCursor`/`decodeCursor` (the base64url cursor codec both features need) live in `#lib/pagination.utils.js`, shared rather than duplicated.

This path only fires for an **unfiltered** trending browse (`sort=trending` with no `category`/`type`/`q`) — combined with another filter, `GET /products` still falls back to `reviewedAt desc` scoped by that filter. A real per-filter ranked trending view would need a separate cached snapshot per filter combination, which is exactly the "don't generate thousands of caches unnecessarily" tradeoff the homepage rail's own design already ruled out (see `../trending/README.md`); this endpoint draws that same boundary rather than reintroducing the problem for its paginated version. Same cold-start behavior as the rail: if the trending candidate list is empty on the first page, `productService.listPublic` falls through to the ordinary `reviewedAt desc` path for that request instead of showing an empty page.

Like the `totalStock` gap above, `collections` and `wishlist` don't call `withSalesStats` yet, so their cards currently show 0 (the whole social-proof line hides, per `ProductCard`'s `creatorBuyerCount > 0 || unitsSold > 0` guard) rather than stale or fake numbers — same "known, not yet migrated" state, not a regression.

## Rating summary is a write-time refresh, not an incremental counter

`Product.avgRating`/`reviewCount`/`rating{1-5}Count` follow the exact same pattern as `wornByCount` above: `refreshRatingSummary` re-`groupBy`s the product's non-deleted `ProductReview` rows and overwrites all six columns in one query, rather than incrementing/decrementing them as reviews are created/updated/deleted. Triggered from the owning `product-reviews` module (`productService.recomputeRatingSummary` → this method) after every write there, the same "cross-module denormalized field refreshed by calling back into `products`' own repository/service" shape `recountWornBy` already established. See `../product-reviews/README.md` for why a running increment/decrement was rejected here specifically (an edited review's _rating_ changing can't be kept correct by a simple increment/decrement pair the way a plain count can).

## Sizes come from the brand's own size standard, not free text

A product's sizes are picked from one of its brand's size standards: `sizeStandardId` plus `sizes: { standardLabelId, stock, fitRange? }[]`, resolved server-side through `sizeStandardService.getOwnedLabelsInStandardOrder` (see `../size-standards/README.md`). A label from another brand's standard, or from an archived one, is a 404. The sizes are stored in the standard's order whatever order the brand ticked them in. `ProductSize.label` is a plain copy made once: renaming or removing a standard's size later never changes a product that already exists.

## Size charts — fit ranges, stretch and brand size standards

Every `ProductSize` can carry the height (cm) and weight (kg) range the brand cut it for: `minHeightCm`/`maxHeightCm`/`minWeightKg`/`maxWeightKg`. `Product.isStretchable` says whether the fabric stretches (null until the brand says), and `Product.sizeStandardId` points at the brand's own size scale the labels came from (`BrandSizeStandard`, see `../size-standards`). Shoppers' recommendations come from these ranges through `recommendFitSize` in `@outfiqe/utils`, never from the label, because an "M" means something different at every brand.

**The database guards the ranges, not just Zod.** Two CHECK constraints sit on `product_sizes`: `product_sizes_fit_range_complete` (all four ends set or none) and `product_sizes_fit_range_valid` (height 50–230, weight 10–200, each min ≤ max). Like `product_sizes_stock_non_negative`, they were added `NOT VALID` and then validated so they don't hold a long lock. `user_fit_profiles_measurements_valid` holds shoppers' saved measurements to the same bounds.

**Existing products were moved onto brand standards by the migration.** `20261010120000_add_brand_size_standards_and_fit_ranges` gives each brand one standard per product type it sells (named "`<type label>` sizes", with the type's slug appended when two types share a label), holding exactly the labels that brand's products of that type already use. Labels keep the order the old admin catalog gave them, then the products' own order. Every product of that brand and type is linked to it. The backfill read the old admin catalog (`size_options`) for label order, so it could only be tested while that table existed; it was verified against fixtures and real dev data before `20261010180000_drop_size_options_and_saved_sizes` dropped the old catalog and saved sizes.

**Editing a chart never replaces sizes.** `PUT /products/:id/size-chart` takes `{ isStretchable, sizes: [{ sizeId, fitRange | null }] }` and updates those rows in place, so it works on sizes that have already sold (unlike a type change, which replaces sizes and can hit `SIZES_IN_USE`). Every `sizeId` must belong to the product; one that doesn't rolls the whole edit back with `404 SIZE_NOT_FOUND`. `PATCH /products/:id` can also change `isStretchable` on its own; a type change to a type without charts clears it.

**What shoppers see.** `GET /products/:id` adds `fitRange` to each size, plus `isStretchable` and `hasSizeChart` (the type takes charts and every size has a range). When an admin turns charts off for a type, stored ranges and stretch stay in the database but the product page gets `null`s, so switching it back on restores them.

**"Find what fits me" — `GET /products/fits?heightCm&weightKg&type&category&cursor&limit`.** It reuses `buildPublicWhere`, so every public-listing rule still applies (approved, not deleted, brand active, sold-out thrift hidden), and adds one condition: the product's type takes charts and it has an in-stock size whose ranges contain both the height and the weight, ends included. All of that runs in one Prisma query; only the page's own rows (at most `limit`) go through `recommendInStockFitSize`, which runs `recommendFitSize` over the in-stock sizes to label each card with `recommendedSize`. Newest first, keyset cursor on the product id like the default browse. Behind the `size_fit` feature flag (404 while it's off) and rate-limited per IP (60 a minute), since it's public and scriptable.

**Height and weight never reach the logs.** They travel as query parameters, so `http-logger` and Sentry's `beforeSend`/`beforeSendTransaction` (`instrument.ts`) replace them with `[redacted]` via `#lib/log-redaction.utils.js`.

**Product types decide whether a chart makes sense.** `ProductType.supportsFitRanges` is false for headwear, footwear and accessories (`DEFAULT_PRODUCT_TYPES` in `@outfiqe/utils`), where height and weight say nothing about size. Sending a range or a stretch value for such a type is refused with `422 FIT_RANGES_NOT_SUPPORTED`. Charts are optional for now; making them required for new products is a later rollout step (see the size-fit PRD).

## Restocking, editing, and deleting all work regardless of status

`PATCH /products/:id/stock` (`productService.adjustStock`), `PATCH /products/:id` (`productService.update`), and `DELETE /products/:id` (`productService.delete`) all used to be — or in `update`'s case, still could reasonably have been — locked once a product went `APPROVED`, on the theory that a live listing shouldn't quietly change after admin reviewed it. That lock was removed everywhere: a brand can restock, edit, or pull a live product at any time, no re-review required. The tradeoff (a brand could swap in different photos/copy post-approval without anyone re-checking) was accepted deliberately in favor of self-serve control — see this module's owning feature docs (`apps/web/src/features/brand-dashboard/README.md`) for the product-level reasoning.

`adjustStock` reuses `decrementStock`/`restoreStock` directly (a positive `delta` restores, a negative one decrements and 409s if it would go below 0) inside a `$transaction`, sorted by `sizeId` for the same deadlock-avoidance reason as `decrementStockForItems` above. It only ever touches sizes it first confirms belong to the caller's own product.

## Editing a product's type replaces its sizes — and can fail if they've sold

Whether sizes need replacing isn't decided by whether `type`/`sizes` are present in the request body — a client that always submits the full form (the normal case) sends `type` on every edit regardless of whether it actually changed. `productService.update` instead resolves the submitted `type` slug to a `ProductType` row and compares its id against the product's _current_ `productTypeId` (already fetched via `requireOwnedProduct`), only treating it as a real type change — requiring `sizes` with their `sizeStandardId` and resolving them against the brand's standard the same way `create` does — when they differ. (An earlier version of this used a schema-level `.refine` keyed on field presence instead; it rejected every ordinary edit that happened to include an unchanged `type`, since `sizes` would then legitimately be absent. Comparing against the DB row's real value is the only version of this check that's actually correct.) A real type change also writes stock levels for the new sizes, so it needs `stock:manage` on top of `products:edit` (checked before any write); repeating the current type needs only `products:edit`. When a real type change does need new sizes, `productRepository.update` performs `sizes: { deleteMany: {}, create: [...] }` as one nested write inside the same `prisma.product.update` call.

That `deleteMany` can fail: `OrderItem.size` is `onDelete: Restrict`, so Postgres refuses to delete a `ProductSize` row that's ever been ordered. Rather than pre-checking every size for order history (a second round trip, and still racy), `update` just attempts the write and catches the resulting foreign-key error (`isForeignKeyConstraintError`), turning it into a plain `SIZES_IN_USE` 409 — "some of its current sizes already have orders and can't be removed." The brand's only path forward there is to leave the type as-is; there's no partial-replace or force option, on purpose, since silently keeping some old sizes around after a type change would be confusing (they'd belong to the wrong type's catalog).

## Delete is soft

`OrderItem.product` is also `onDelete: Restrict`, so a real `DELETE` was never an option once a product has sold even once. `Product.deletedAt` (mirroring `CreatorLook`'s existing soft-delete column) is set instead by `DELETE /products/:id`, and every customer/brand/admin-facing read (`listPublic`, `listTrending`, `listNewArrivals`, `findPublicById`, `listByBrandId`, `listForReview`, `countPublic`, `findApprovedByIds`) filters `deletedAt: null`. Nothing references `Product` by a foreign key that would need cleanup on a soft delete — `sizes`/`images`/`cartItems` etc. would all cascade on a _real_ delete, but a soft delete never triggers that, so they're simply orphaned-but-invisible.

`requireOwnedProduct`/`requirePendingProduct` both treat an already-deleted product as `NOT_FOUND`, so a second delete, an `update`, or `adjustStock` against it all fail the same way a nonexistent product would. `order.service.ts`'s Buy Now path (see `../orders/README.md`) also checks `deletedAt` directly alongside `status`, since it reads the product independently of these listing queries.

## `q` is ranked Postgres full-text search, not `LIKE`

`GET /products?q=...` used to be a plain `name.contains(insensitive)` filter — a substring match with no ranking, no typo tolerance, and no way to weigh a match on the product's own name higher than a match on its brand. It's now backed by a hand-written Postgres function, `search_products` (`prisma/migrations/20260818084921_add_product_search/migration.sql`), called from `productRepository.searchProductIds` via a parameterized `prisma.$queryRaw`.

**Why hand-written SQL, not something Prisma can model:** the weighting requirement (name > brand > category > type) needs a `tsvector` built from data on three different tables (`products.name`, `brands.name` via `brand_id`, `categories.name` via the implicit `_CategoryToProduct` join table). A Postgres `GENERATED ALWAYS AS (...) STORED` column can only reference columns on its own row, so it can't reach across those joins — a plain generated column would only ever have gotten `products.name` into the vector. The migration uses a real column (`products.search_vector tsvector`, `Unsupported("tsvector")?` in `schema.prisma`) kept in sync by triggers instead:

- `products_search_vector_sync` (`BEFORE INSERT OR UPDATE ON products`, no column filter) computes the row's own vector via `products_compute_search_vector(id, name, brand_id, product_type_id)` — which now joins `product_types` for the type's `label` — and assigns it to `NEW.search_vector` directly. (Migration `20260903193000_convert_product_type_to_table` swapped the old `p_type text` arg for `p_product_type_id uuid` when garment types became a table.)
- A brand rename, category rename, or garment-type rename doesn't touch any row in `products` at all, so it can't fire that trigger on its own. `brands_cascade_search_vector` / `categories_cascade_search_vector` / `product_types_cascade_search_vector` (`AFTER UPDATE OF name`/`label`) and `category_links_cascade_search_vector` (`AFTER INSERT OR DELETE` on `_CategoryToProduct`) each cascade by running `UPDATE products SET search_vector = search_vector WHERE ...` — the value on the right is a no-op, but writing to that column is enough to fire the unconditional `BEFORE UPDATE` trigger above, which then overwrites it with a freshly computed one. This is why `products_search_vector_sync` deliberately has no `OF name, brand_id, product_type_id` column filter: an unfiltered `BEFORE` trigger is what makes the cascade trick work at all.
- On product creation, categories are attached via a Prisma nested `connect`, which runs as a separate `INSERT INTO _CategoryToProduct` statement _after_ the product row itself is inserted. So the `BEFORE INSERT` trigger's first pass computes the vector with no categories yet (the join table has no rows for this product at that instant) — then the `_CategoryToProduct` insert trigger corrects it moments later, still inside the same transaction. The row is only ever visible to other transactions once committed, so this is invisible outside the write itself, not a real staleness window.

**Why this survives future `prisma migrate dev` runs:** the trigger functions and triggers themselves are pure hand-written SQL that Prisma's diff engine has no model of at all, so it will never generate a migration that touches or reverts them. The indexes are a different story, and got this wrong once (see incident note below): `products.name`, `users.handle`, `users.name`, and `creator_looks.caption` are ordinary `String` columns fully declared in `schema.prisma`, so Prisma fully manages them — an index that exists in the database but isn't declared via `@@index` reads to Prisma's diff engine as unwanted drift, and it will propose a `DROP INDEX` migration for it on the next `migrate dev`, even for a hand-written index created purely via raw SQL in an earlier migration. The fix is to declare the index in `schema.prisma` too, with `map` pinned to the exact name the hand-written migration already gave it so Prisma treats it as already satisfied rather than proposing a rename:

```prisma
@@index([name(ops: raw("gin_trgm_ops"))], type: Gin, map: "products_name_trgm_idx")
@@index([searchVector], type: Gin, map: "products_search_vector_idx")
```

This also works for `searchVector` even though its column type (`Unsupported("tsvector")?`) isn't Prisma-managed — the index declaration and the column declaration are validated independently. The one rule this depends on: never edit `searchVector`'s type/attributes, or any of these `@@index` lines, in `schema.prisma` casually — any real change there needs a matching hand-written migration, not an auto-generated one. Don't run `prisma db push` against this schema for the same reason (it reconciles more aggressively and isn't migration-history-aware).

**Incident, 2026-08-19:** before these `@@index` declarations existed, `prisma migrate dev` proposed exactly the `DROP INDEX` migration described above for all 5 hand-written indexes (`products_search_vector_idx`, `products_name_trgm_idx`, `users_handle_trgm_idx`, `users_name_trgm_idx`, `creator_looks_caption_trgm_idx`). Someone accepted the prompt, it applied and dropped all 5, and the generated migration folder was deleted from disk before being committed — leaving the dev DB with an orphaned `_prisma_migrations` row (`20260819074137`) pointing at a migration no longer on disk, plus a real drift (missing indexes) that `prisma migrate dev` then refused to proceed past. Fixed by re-running the original `CREATE INDEX` statements, deleting the orphaned migration-history row, and adding the `@@index` declarations above so the same prompt can't recur.

If `products` grows large enough that a first-time index build becomes a concern, split `products_search_vector_idx`/`products_name_trgm_idx` into their own follow-up migration using `CREATE INDEX CONCURRENTLY` (Prisma detects `CONCURRENTLY` in a migration file and automatically skips wrapping _that_ migration in a transaction) — not done here since it would force the whole migration non-transactional for what's currently a fresh table.

**Ranking**: `search_products` blends three signals and takes the best score per product — `ts_rank` against a `websearch_to_tsquery` (handles arbitrary user text, including quotes/operators, without throwing), `ts_rank` against a hand-built prefix query (every word turned into a `word:*` lexeme, for search-as-you-type on a partially-typed query), and `pg_trgm` `word_similarity()` against `products.name` (typo tolerance — catches "jaket" for "jacket" that full-text search's stemming won't). The prefix-query text is sanitized to `[[:alnum:]\s]` before being hand-assembled into `to_tsquery` syntax, since raw user text fed there (unlike `websearch_to_tsquery`) can throw a syntax error on `&`/`|`/`(`/`:` etc. — this is a correctness/availability concern, not an injection one, since every value that actually reaches SQL still goes through `$queryRaw`'s bound parameters.

`word_similarity()`, not plain `similarity()`, and the admission check uses the indexable `<%` operator rather than a bare function call in `WHERE` — `similarity()` compares trigram sets over the _whole_ (often multi-word) product name, which dilutes badly on short queries against multi-word names ("jaket" vs "Soft Blazer Jacket" scored ~0.19, below any usable threshold); `word_similarity()` instead scores the query against its best-matching substring of the name and scored the same case at 0.44. The threshold itself (`SET pg_trgm.word_similarity_threshold = 0.4` on the function, function-scoped rather than relying on the session GUC's own default so it can't silently drift if a connection pool or role ever overrides it) isn't pg_trgm's default — it's calibrated against this catalog: real typo matches scored 0.44–0.71, while unrelated words that happen to share a couple of trigrams ("cargo" against "Camel Wool Coat", "Cable Knit Sweater", "Rhinestone Trucker Cap" — all short strings, so a couple of incidental shared trigrams pushes the ratio up a lot) topped out at exactly 0.33. 0.4 sits in the gap: wide enough to admit the former, tight enough to reject the latter. Tuned in `prisma/migrations/20260818140000_tune_product_search_trigram_threshold` (the original `20260818084921_add_product_search` migration shipped with a looser, untuned version of this same logic — this follow-up migration is the fix, not a schema change, which is also why it doesn't touch `schema.prisma`).

**A single unrelated long word can still slip past that threshold — `word_similarity()`'s "best-matching substring" semantics cut both ways.** Searching "formal" surfaced "Performance Track Jacket" (tagged `Streetwear`/`Athleisure`, nothing formal about it) because `word_similarity('formal', 'Performance Track Jacket')` = 0.43 — just over the 0.4 gate — since "formal" is almost entirely a contiguous substring of the single word "performance" (`perf-ORMA-nce` / `f-ORMA-l`). That score sits right next to the genuine "jaket"/"Soft Blazer Jacket" typo case (0.44), so raising the threshold to exclude one would also exclude the other — no single cutoff on the whole-name score separates them. What does separate them: comparing the query against `p.name`'s individual words with plain `similarity()` instead of the whole string. Diluted-whole-string dilution isn't a problem per-word (nothing else is in the comparison to dilute it), so a real match to one word scores high ("jaket" vs "jacket" = 0.44) while a coincidental substring inside a longer, unrelated word scores low ("formal" vs "performance" = 0.19, "cargo" vs "camel"/"coat" = 0.2/0.1). `prisma/migrations/20260818170000_fix_product_search_trigram_false_positive` keeps the original `<%` operator as the fast, GIN-indexed admission check (so index usage on `products_name_trgm_idx` is unchanged for the common case) and ANDs it with an `EXISTS` over `regexp_split_to_table(p.name, '\s+')` requiring the same 0.4 threshold against at least one whole word — the extra per-word check only ever runs against the already-small set of rows the indexed `<%` scan admits, not the full table.

**Filters compose in the same query**, not as a post-filter: `p_category_id`, `p_type`, `p_brand_id`, `p_min_price`/`p_max_price`, `p_in_stock_only` (an `EXISTS` against `product_sizes.stock > 0`) are all plain `AND`s in `search_products`'s `WHERE` clause, and the same `minPrice`/`maxPrice`/`inStock` query params are also honored by the non-search browse path (`buildPublicWhere`) for consistency — a client shouldn't see those params behave differently depending on whether `q` is present.

**Pagination is offset-based**, not the `id`-keyset `buildCursorPage` every other paginated list in this module uses — rank isn't a stable, monotonic column to seek on. `search_products` takes `p_limit`/`p_offset` directly and returns `total_count`/`brand_count` as window-free aggregates (a separate `counted` CTE, since Postgres doesn't support `COUNT(DISTINCT ...)` as a window function) computed over the _whole_ matched set before `LIMIT` is applied. `productService.listPublic`'s `q` branch encodes/decodes that offset as `{ offset }` via the same `encodeCursor`/`decodeCursor` (`#lib/pagination.utils.js`) the `sort=trending` snapshot cursor already uses — see the note below.

**`cursor` was `z.uuid()`, which silently broke `sort=trending` pagination past page 1**: found while wiring this up, not something introduced by it. `listPublicProductsQuerySchema.cursor` validated as a strict UUID, but the `sort=trending` branch above already returns a base64url-encoded `{ sessionId, offset }` snapshot cursor (see the section below) — a real second page request would have 422'd before ever reaching the service. `cursor` is now a generic opaque `z.string().min(1)`, decoded downstream by whichever branch owns that pagination style (`id`-keyset, trending snapshot, or this search offset) — it was never meant to be validated as a UUID shape at the boundary.

**Sanity-checking after seeding data**: `prisma/sanity-checks/search-products.sql` runs `search_products` against a couple of real/typo'd queries and two `EXPLAIN ANALYZE`s — one on the function itself (opaque: Postgres shows a plain `Function Scan`, since `search_products` is a black box to the planner from the caller's side) and one on the inlined matched-rows query, which is what actually shows whether the GIN/trigram indexes are in play. At small seed-scale row counts, expect the planner to legitimately choose a `Seq Scan` over the indexes (cheaper on a handful of rows) — that's not a bug; the script also runs the same predicate with `enable_seqscan = off` to confirm the indexes exist and are valid, independent of whether the planner would pick them at the current table size. Run it with `docker exec -i outfiqe-postgres-1 psql -U outfiqe -d outfiqe_db < apps/api/prisma/sanity-checks/search-products.sql` (or point `psql` at whatever `DATABASE_URL` you're using) after `pnpm db:seed` or any other seed data is in place.

## Migrations that recreate `search_products` must load `pg_trgm` first

`search_products` is created with `SET pg_trgm.word_similarity_threshold = ...`. On a managed Postgres (production is Supabase) a non-superuser may set that parameter on a function only once the `pg_trgm` library is loaded in the session; otherwise the migration fails with `permission denied to set parameter`. Earlier migrations got away with it because something before them in the same deploy had already called a `pg_trgm` function. `20260917154458_load_pg_trgm_before_search_function` exists for that reason: it calls `similarity()` once so the migration after it always finds the extension loaded. Any future migration that recreates a function with a `pg_trgm.*` setting should be preceded by the same call.

The audience filter added an eleventh argument, `p_audiences`. Its migration drops the ten-argument
signature; a previous API version still resolves to the new function because the argument has a
default.

## `GET /products/autocomplete` is a small, cached slice of `search_products`

`productService.autocomplete` doesn't have its own SQL function — it calls `productRepository.searchProductIds` with a small fixed `AUTOCOMPLETE_LIMIT` (6) and no filters, the same ranked-id path `listPublic`'s search branch uses, then hydrates via `listApprovedByIds` and maps to a minimal `ProductSuggestion { id, name, brand, imageUrl }` instead of the full public product shape — a typeahead dropdown doesn't need stock/category/pricing data.

**Two-tier caching, memory in front of Redis.** Autocomplete fires on every keystroke across every visitor typing in the search box, and many of those queries repeat within the same short window (lots of people typing "j", "ja", "jac"...) — caching pays off more here than almost anywhere else in the app. `autocompleteMemoryCache` (an `LRUCache` from the `lru-cache` package, module-scoped in `catalog/catalog.service.ts`, capped at `AUTOCOMPLETE_MEMORY_CACHE_MAX_ENTRIES` = 500 entries) is checked first; a miss falls through to the existing Redis `cacheService` (`cache:product-autocomplete:<normalizedQuery>`, `CACHE_TTL.PRODUCT_AUTOCOMPLETE` = 120s — shorter than the other `CACHE_TTL` entries since autocomplete should reflect new/changed inventory sooner than a homepage rail); a miss there runs the real query and populates both. The in-process LRU shares the same TTL as Redis (`CACHE_TTL.PRODUCT_AUTOCOMPLETE * 1000` ms) so a given process's memory cache can't outlive what Redis would still consider fresh. This is deliberately backend-only: the frontend doesn't need a matching client-side LRU, since TanStack Query's own query cache (already used for every other query in the web app) already gives each browser session equivalent per-query-key memoization via `staleTime` — see `apps/web/src/features/products/hooks/useProductAutocomplete.ts`.

Like `search_products`, the query text goes through `$queryRaw`/`Prisma.sql` bound parameters, not string interpolation — no injection surface, same as the full search path.

## Brand-funded discounts — `ProductDiscount`, effective price, and the discount ceiling

A brand can set, schedule, edit and remove a sale price on its own product, self-serve, no admin
involvement — `POST/PATCH/DELETE /products/:id/discount`, owned by `discounts/discount.service.ts`'s
`setDiscount`/`updateDiscount`/`removeDiscount`. The actual pricing math (what a discount is worth,
whether it exceeds the ceiling) lives in `../discounts/discount.utils.ts`
(`resolveBrandFundedUnitPrice`, `isBrandDiscountWithinCeiling`) — this module owns the schema, the
CRUD, and wiring the result into every product read; it never duplicates the arithmetic.

**At most one active discount per product, enforced by the write path, not a DB constraint.**
`createDiscount` deactivates any existing `isActive` row for the product and inserts the new one in
the same transaction. `updateDiscount`/`removeDiscount` operate on "the product's current active
discount" (`findActiveDiscount`), since the route is `/products/:id/discount`, not
`/products/:id/discount/:discountId` — there's no discount id in the URL for a brand to target.
`findActiveDiscountsByProductIds` (the batched read `orders`' checkout uses) still resolves ties by
most-recently-created if more than one active row is ever found for the same product — a defensive
fallback for a state the write path shouldn't produce, not the primary mechanism.

**The 70% ceiling is enforced twice, asymmetrically, and that's intentional.** For a `PERCENT`
discount, `setProductDiscountSchema`/`updateProductDiscountSchema` already bound
`percentBasisPoints` to `MAX_BRAND_DISCOUNT_BASIS_POINTS` — a percent is price-independent, so the
schema alone fully enforces the ceiling before the request ever reaches the service, and
`isBrandDiscountWithinCeiling`'s check is unreachable for that type (verified in
`discounts/discount.integration.test.ts` — the same over-ceiling percent value 422s at validation).
For a `FIXED` discount, `fixedAmount` is just bounded to `[PRICE_MIN, PRICE_MAX]` in the schema
because the schema has no way to know a specific product's price — whether a given rupee amount is
"more than 70%" depends on which product it's attached to. That check can only happen in the
service, against the product row already fetched for the ownership check, which is exactly where
`setDiscount`/`updateDiscount` call `isBrandDiscountWithinCeiling(product.price, discount)`.

**PATCH merges onto the existing row field-by-field, including a same-request cross-check that
needs the DB value.** Switching `discountType` mid-edit without also sending the new type's amount
field would otherwise leave a stale `percentBasisPoints`/`fixedAmount` from the old type sitting on
the row — `updateDiscount` explicitly nulls out the field that no longer applies when
`discountType` changes, and requires the new type's amount field to be present (from the request or
the existing row) before saving. `endsAt > startsAt` is re-validated after merging for the same
reason: a request that only sends `startsAt` needs it checked against the existing `endsAt`, not
just against itself.

**Effective price is read via a filtered Prisma `include`, computed at the mapper, never stored.**
`withActiveDiscount()` (in `product.query-helpers.ts`) is a function, not a static object literal —
its `startsAt`/`endsAt` window check needs `new Date()` evaluated per request, not frozen at module
load. It's spread into every public/brand-facing product query (`listPublic`, `listTrending`,
`listNewArrivals`, `listApprovedByIds`, `findPublicById`, `listByBrandId`, `create`, `update`) —
deliberately not `listForReview`, the admin moderation queue, which has no customer-facing pricing
concern. `toPublicProduct`/`toBrandSummary` (`product.utils.ts`) then call
`resolveBrandFundedUnitPrice` once per row to derive `effectivePrice` (both view types) and
`discountPercent`/`activeDiscount` (public and brand views respectively) — the same "compute at
read time from a batched query, never a stored column" shape `totalStock` and the sales-stats
fields already use in this module, for the same reason: a stored value can drift, a live read
can't.

**`ProductWithBrand.discounts` is optional, same tolerance this module already accepts for
`totalStock`.** `collections` and `wishlist` build their own product-shaped objects without a real
`Product` fetch (see the "Low stock is computed, not stored" section above) and call
`toPublicProduct` directly; forcing them to also fetch and thread through discount data would push
a repository concern onto unrelated modules for a rarely-discounted-there surface. Absent
`discounts`, `toPublicProduct` treats the product as having no active discount — full price, no
badge — the same graceful-gap behavior already documented for stock and social-proof counts on
those two callers.

**`brandDiscountAmount`/`listUnitPrice` on `OrderItem` are `orders`' concern, not this module's** —
see `../orders/README.md` for how checkout resolves each line's discount at the moment of purchase
and why `BrandPayout.grossAmount` stays computed from the discounted price with zero changes to the
settlement math itself.

## `sort` on `GET /products` reuses `listPublic`, not a new endpoint

`listTrending`/`listNewArrivals` (`/products/trending`, `/products/new-arrivals`) are flat, unpaginated top-N reads for the homepage rails — they stayed untouched. When the web app needed real paginated "see more" pages for those rails, the cheaper and more consistent option was to add `sort: "newest" | "trending" | "new-arrivals"` (`PRODUCT_SORT`, shared via `@outfiqe/utils` since the web app needs the same values) to the already-paginated `listPublic`/`GET /products` instead of building separate cursor-paginated endpoints from scratch. `listTrending`'s own query already showed this was viable for `trending`: it's `orderBy: { reviewedAt: "desc" }` with no real popularity score behind it at all, structurally identical to `listPublic`'s default `orderBy: [{ createdAt: "desc" }, { id: "desc" }]` — swapping the sort field and adding the `id` tiebreaker for cursor stability was the only change needed. `new-arrivals` reuses the same default `createdAt desc` ordering as `newest` and only adds `listNewArrivals`'s `createdAt >= now - NEW_ARRIVAL_WINDOW_MS` condition to the `WHERE` clause via the shared `buildPublicWhere` helper — used by both `listPublic` and `countPublic` so the paginated results and the "X pieces from Y brands" count they compute never drift out of sync with each other. `sort` defaults to `"newest"`, so every existing caller of `listPublic`/`GET /products` (category browsing, brand pages) is unaffected.

## `image` on public product responses — responsive variants alongside `imageUrl`

Every public product shape (`PublicProduct`, `PublicProductDetail`) carries `image: ResponsiveImage | null` next to the unchanged `imageUrl` string. `image.url` is always exactly `imageUrl` (the original upload), so nothing that reads `imageUrl` needs to change; `image.sources` adds per-format (`avif`/`webp`/`jpeg`) `srcSet` strings and `image.lqip` a base64 blur placeholder, both for consumers that can render a `<picture>` with an instant preview.

`image` is built by `toResponsiveImage` (`#lib/responsive-image.utils.js`) from the first gallery `ProductImage`'s optional `imageAsset` link to `ImageProcessingAsset`. The list queries load only `{ status, encodedVariants, lqip }` for the first image via `withFirstImageAsset` (`take: 1`); `findPublicById` loads it for the whole gallery via `withGalleryImageAssets`. A completed asset with unparseable `encodedVariants` degrades to the fallback-only shape rather than throwing on the catalog read path.

`POST`/`PATCH /products` accept an optional `imageAssetIds` array that lines up one-to-one with `imageUrls` (a `null` slot means "no processed asset for this image"; a Zod refine rejects a length mismatch). The service calls `imageProcessingService.assertAssetsOwnedBy` before the write so a brand can't attach another user's asset (404 if any id isn't theirs), and the repository sets each `ProductImage.imageAssetId` by position — on create, and on `update`, which replaces the whole image set but keeps the asset of any photo whose URL was already saved and whose slot is `null`. Web gets these ids from `POST /uploads/pipeline`. Until a create/update actually sends them, `imageAsset` is null and `image` is the fallback-only shape `{ url: imageUrl, lqip: null, sources: [] }` — identical information to `imageUrl` alone.

## `isSaved` on every public listing is batched per page, not per product

`listPublic`, `listPublicByBrand`, `listTrending`, and `listNewArrivals` all now call a shared `hydrateSavedFlags(products, viewerId)` after fetching the page, rather than each `PublicProduct` carrying its own real `isSaved` from the start. `toPublicProduct` sets `isSaved: false` unconditionally; `hydrateSavedFlags` is the only thing that ever overrides it, and only for an authenticated viewer. It calls `wishlistRepository.listSavedProductIds(viewerId, productIds)` exactly once per page — a single `WHERE userId = ? AND productId IN (...)` — never once per listed product, which is what an N+1 version of this would have cost across a shop grid, every brand page, and both home rails. An anonymous viewer skips the call entirely and gets `isSaved: false` for everything, correctly. `GET /products`, `/products/trending`, `/products/new-arrivals`, and `/brands/:id/products` all needed `optionalAuth` added to their routes for this — none of them resolved a viewer before, since nothing on the response depended on one.

Before this, only `GET /products/:id` (`getPublicDetail`) ever computed real `isSaved` — every listing view showed `isSaved: false` unconditionally, so the wishlist heart on a shop grid or a home rail tile only ever reflected what was clicked during that page's own session, never the shopper's actual saved state. See `apps/web/src/features/wishlist/README.md` for the frontend half of this fix.

## Thrift listings — a tag, not a taxonomy, and a sold-out one hides itself

A brand can mark a product `isThrift` (secondhand/one-of-a-kind) alongside a required
`thriftConditionRating` (`LIKE_NEW`/`GOOD`/`FAIR`) and `thriftConditionNotes` — enforced together by a
conditional Zod `.refine()` on `createProductSchema`/`updateProductSchema` (the same shape
`setProductDiscountSchema` already uses for its own type-dependent amount field). A thrift product
stays in its real category/type — there is no separate "Thrift" category — so `?thrift=true` on
`GET /products` (and the matching `p_thrift` param on `search_products`) is a plain composable
filter, exactly like `inStock`, not a new taxonomy or a `sort` value: thrift narrows the set, it
doesn't rank it. See `docs/PRD-THRIFT-LISTINGS.md` for the product spec.

**A sold-out thrift product is excluded from every shopper-facing listing, unconditionally, the
moment its last unit sells — never just when a shopper opts into `inStock=true`.** Unlike an
ordinary product (which can restock and stays listed at zero stock, see the existing
`fix/product-out-of-stock-cta` treatment on the web side), a thrift piece is one-of-a-kind by
definition and can never restock. `excludeSoldOutThrift` (`catalog/catalog.repository.ts`) — `{ isThrift:
true, sizes: { every: { stock: { lte: 0 } } } }`, wrapped in a `NOT` — is folded into
`buildPublicWhere` and into `listTrending`/`listApprovedByIds`/`listNewArrivals`'s own inline
`where` clauses (those three don't route through `buildPublicWhere`, so the exclusion has to be
added at each one individually). `every` on a product's `sizes` relation is vacuously true when
there are zero sizes at all, which correctly excludes that edge case too. `listApprovedByIds` gets
it specifically so a stale cached trending/sale ranking (refreshed on its own ~15–30 min interval)
can never re-surface a thrift item that sold out since the last recompute.

**`findPublicById` (`GET /products/:id`) is deliberately the one read path that never applies this
exclusion.** A sold-out thrift product's own page has to stay reachable — a shared link, a browser
history entry, an old cart/wishlist reference — rather than 404ing on something that was real
moments ago. `isThriftSoldOut(isThrift, totalStock)` (`product.utils.ts`) is computed at the mapper
level and surfaces as `isSoldOut` on every public product shape; the web product-detail page uses it
to show "Sold — this one-of-a-kind piece is gone" in place of the ordinary "Out of stock" copy,
reusing the exact same disabled-CTA mechanics either way. `listByBrandId` (the brand's own `/products
/mine`) also never applies the exclusion, on purpose — a brand keeps seeing their own sold-out
listings, marked `isSoldOut`, for their own record-keeping. `getMineById` (`GET /products/mine/:id`)
returns one product in that same owner shape for the brand's product detail pages: it includes
products still in review and answers 404 for another brand's or a deleted product.

**Naming note:** this is unrelated to the platform's gamification `Badge`/`UserBadge` system
(`../badges`). Don't call the Thrift indicator a "badge" in code or conversation — it's a plain
product attribute, never an earned collectible.

**`cursor` on `GET /products` is opaque but not unchecked.** `publicProductsCursorSchema` accepts either a UUID (the `id`-keyset branches) or text that `isOpaqueCursor` can decode to an object (the trending snapshot and search offset branches), capped at `PUBLIC_PRODUCTS_CURSOR_MAX_LENGTH`. Anything else is a 422 `VALIDATION_ERROR`. Before this, `decodeCursor` swallowed bad input and every branch quietly fell back to page one, so a stale or tampered cursor looked like a successful first page.

## Audience — who a product is for

`Product.audience` is `WOMEN`, `MEN`, `UNISEX` or null. Creating a product requires it; an update may
change it but never clear it. Products listed before the label existed stay null: they appear
everywhere until someone picks an audience filter. There is no backfill, because guessing who a
product is for would hide it from shoppers on the strength of the guess.

**User-facing flow.** A shopper picks Women, Men or Unisex. Women shows `WOMEN` and `UNISEX`, Men
shows `MEN` and `UNISEX`, Unisex shows only `UNISEX`. The rule lives once, in
`PRODUCT_AUDIENCES_SHOWN_FOR` (`@outfiqe/utils`). A brand sees how many of its products are
unlabelled and labels up to 50 at once. Outfiqe staff can label any product, whatever its status.

**Technical flow.**

- `GET /products?audience=women|men|unisex` → `listPublic` → `buildPublicWhere` for browsing, or the
  `p_audiences` argument of `search_products` when `q` is set. Like every other filter, it bypasses
  the unfiltered trending and sale snapshots, so a cached ranking is never shown under a filter.
- `GET /products/mine?isUnlabelled=true` and `GET /products/mine/audience-summary` for the brand's
  backlog.
- `PATCH /products/mine/audience` → `setMineAudience`: locks the rows, requires every id to be a
  live product of the brand (otherwise 404 and nothing changes), updates them and writes one
  `PRODUCT_UPDATED` activity entry per product whose label actually changed. `updatedCount` counts
  every selected product, including those that already had the label.
- `GET /products/review?isUnlabelled=true` and `PATCH /products/:id/audience` for staff. A real change
  writes a `product.audience-changed` platform audit entry.

The `audience_filter` feature flag only controls whether the screens show the filter and labels. The
API accepts the parameter either way. The brand page listing (`/brands/:id/products`), the fit finder
and autocomplete do not filter by audience.

## Disclosure fields and seller details

- Products carry optional `description`, `material`, `countryOfOrigin`, `careInstructions`,
  `warrantyTerms` and `manufacturerName`. An empty value is stored as nothing.
- While brand selling requirements are on, creating a product needs `material` and
  `countryOfOrigin`. Updates do not ask for them, so existing listings stay editable.
- The public product detail adds `seller` from the brand's verification, only while it is
  `VERIFIED` (`shared/utils/seller-disclosure.utils.ts`). Representative details are never part of
  it.

## Seen on muses

The "seen on" list of a product leaves out muses whose account is not `ACTIVE`. Counts that name no
one are unchanged.
