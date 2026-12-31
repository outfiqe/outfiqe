# Image Processing

## Purpose

The apps/api-side wiring for `@outfiqe/image-pipeline`: the Express route that accepts an upload
and enqueues it, the status endpoint a client polls, the Prisma-backed job-metadata repository, and
the composition root that starts/stops the BullMQ workers and mounts Bull Board. This module owns
no pipeline mechanics itself (no queues, no sharp, no storage-adapter implementations) — all of
that lives in the shared package; this module only supplies the app-specific dependencies
(Prisma, Multer, Express, this app's env/auth/logging) the package's factories are injected with.

## Structure

- `image-processing.errors.ts` — `imageProcessingErrors`, the errors this module raises from more than one place.
- `image-processing.routes.ts` / `.controller.ts` / `.service.ts` — `POST /api/image-processing`
  (Multer disk storage into the pipeline's temp dir, back-pressure check, rate limit, enqueue) and
  `GET /api/image-processing/:assetId` (status + signed variant URLs once complete).
- `image-processing.repository.ts` — `imageProcessingRepository` (app-facing: create, find by
  owner+checksum for idempotency, find by id+owner for the status route) and
  `prismaImageAssetRepository` (implements the package's `ImageAssetRepository` interface — this is
  what gets injected into the workers).
- `image-processing.utils.ts` — priority-tier resolution (`resolvePriorityTier`, from the
  uploader's role/creator status) and the Prisma-row ↔ package-`ImageAssetRecord` mappers.
- `image-processing.storage.ts` — the two `LocalDiskStorageAdapter` instances (temp upload dir,
  processed-output dir), resolved from the package's own `pipelineConfig`, plus one-time
  `mkdirSync` bootstrap (Multer's `diskStorage` engine, unlike this package's adapters, does not
  create its destination directory itself).
- `image-processing.queue.ts` — the Redis connection options, the `ImageProcessingQueues` instance,
  and thin wrappers (`checkImageIngestBackPressure`, `enqueueImageProcessingJob`) the route/service
  call into.
- `image-processing.workers.ts` — `startImageProcessingWorkers`/`stopImageProcessingWorkers`: wires
  every stage worker with this app's Prisma repository, storage adapters, and winston logger;
  attaches a `CircuitBreaker` per downstream-dependent stage (resize/optimize/thumbnail all read
  from storage or write to Postgres); attaches dead-letter-on-exhaustion listeners for every stage
  queue; schedules the cleanup repeatable job. Called once from `src/index.ts` at boot.
- `image-processing.queue.ts` — the image queues, which `app.ts` hands to the shared queue
  dashboard (`#lib/queue-dashboard.utils.js`) together with the outbox queues, so every BullMQ
  queue shows up in one Bull Board at `/internal/queues`.
- `image-processing.constants.ts` / `.schemas.ts` / `.types.ts` — upload limits/allowed mime types,
  the `:assetId` param schema, and the public (frontend-facing) asset/variant response shapes.

## Funnel

**User-facing:** a user submits an image via `POST /api/image-processing` (multipart, field
`file`) → gets back `202 { asset: { id, status: "pending" } }` immediately → polls
`GET /api/image-processing/:assetId` until `status: "completed"`, at which point `variants`
(signed URLs per width/format), `thumbnailUrl`, and `lqip` are populated for the frontend to render
a `srcset` with an instant blurred preview.

**Technical:** `POST` → `requireAuth` → rate limit (per-user, Redis-backed, same pattern as every
other write endpoint) → `checkImageIngestBackPressure` (429 + `Retry-After` if the ingest queue is
saturated) → Multer writes the file to the pipeline's temp dir → `imageProcessingController.upload`
loads the uploader's role/creator-status → `imageProcessingService.submitUpload` reads the temp
file back through `imageTempStorageAdapter` (never `fs` directly), computes its checksum, and
either returns an existing `ImageProcessingAsset` row (idempotent re-upload) or creates one and
calls `enqueueImageProcessingJob`, which hands off to the package's `enqueueImageProcessing`
(BullMQ Flow: ingest → resize → optimize, thumbnail triggered by ingest — see the package README
for why). Workers (started once at boot by `startImageProcessingWorkers`) process the flow,
persisting progress back to the same `ImageProcessingAsset` row via `prismaImageAssetRepository`.
`GET /:assetId` reads that row and maps it to signed URLs for the frontend.

## Non-obvious rationale

- **`POST /` shares the upload capacity protection with `/api/uploads`**
  (`#middlewares/upload-capacity.js`, see `shared/middlewares/README.md`), on top of its own
  per-minute limit. A refused upload's temp file is deleted before the error is returned.

- **The file's bytes decide its format, and a failed submit leaves no temp file.** The route's
  content-type allowlist is only a first filter; `validateImageBuffer` rejects any file whose leading
  bytes are not a supported raster format (`422 INVALID_FILE`). `submitUploadForOwner` deletes the
  temp upload when anything in the submit fails. A failure of that delete is only logged, so the
  caller still gets the original error, and the scheduled cleanup sweep removes the file later.

- **Every asset stores its pixel size and the url it was uploaded under.** `submitUpload` already holds the uploaded buffer, so it reads `width`/`height` once with `readImagePixelSize` (`image-processing.utils.ts`, which reuses `validateImageBuffer` from `@outfiqe/image-pipeline`) and writes them, with `source_url`, on `ImageProcessingAsset` at create time. A buffer that can't be decoded is refused with `422 INVALID_FILE` before anything is stored. When the checksum de-dupe finds an existing asset whose size or `source_url` is null (an asset from before these columns), `fillMissingShape` fills them from the same buffer instead of leaving it unknown. `POST /uploads/pipeline` hands the asset's `sourceUrl` back as `url`, so a re-upload of the same photo returns the first upload's url (the duplicate stored copy is deleted). `creator-looks` relies on this: a post photo is only accepted when its url equals its asset's `sourceUrl` and the stored size matches the post's layout (see `../creator-looks/README.md`). The size is the decoded header size, before any EXIF rotation; the web cropper exports upright pixels, so that holds for its uploads.
- **`findOwnedAssetShapes` is the single-query ownership + shape lookup for callers that need more than `assertAssetsOwnedBy`'s count.** It returns `{ id, width, height, sourceUrl }` per id and throws `IMAGE_ASSET_NOT_FOUND` when any id is missing or isn't the caller's.

**This is a new, parallel upload path — it does not replace `modules/uploads`.** The existing
`POST /api/uploads` (Multer memory storage, synchronous `storage.upload()`, used for avatars/simple
image attachments today) is untouched. This module is for the high-concurrency, multi-variant,
async pipeline use case the spec asked for.

**Every domain image now flows through this pipeline.** These models carry an optional
`imageAssetId` (or a purpose-named FK) to `ImageProcessingAsset` (`onDelete: SetNull`), the public
read paths resolve it into a `ResponsiveImage` (`image` / `avatarImage` / `bannerImage` field,
per-format `srcSet` + `lqip`) via `#lib/responsive-image.utils.js`, and every create/update
endpoint that sets the URL also accepts the matching `*ImageAssetId`:

- `ProductImage`, `CreatorLookImage`, `ProductReviewImage` (gallery rows — `imageAssetId` per row)
- `HeroSlide`, `Collection` (`imageAssetId`), plus `HeroSlide.phoneImageAssetId`
- `Brand.bannerImageAssetId`, `Brand.avatarImageAssetId`, `User.avatarImageAssetId`

The web/admin uploaders (`resolvePendingPhotoAssets`, `AvatarUploader`/`BannerUploader`'s
`onUploadWithAsset`, admin `ImageUpload`'s `onUploaded`, `ImageUploader`'s `onUploadWithAsset`) all
upload through `POST /uploads/pipeline`, which returns `{ url, assetId }`. See the `uploads`,
`products`, `creator-looks`, `product-reviews`, `brands` and `creators` module READMEs.

**ADMIN-only endpoints (`hero-slides`, `collections`) skip the per-caller asset-ownership check**
that products / looks / reviews / brand-profile / creator-profile do (`assertAssetsOwnedBy`): every
caller is a trusted admin, the asset was still produced by an authenticated `/uploads/pipeline`
call, and its variant URLs are public either way, so a cross-admin asset id is not a privilege or
data concern.

**Backfill.** `prisma/backfill-image-assets.ts` (`pnpm db:backfill:image-assets`, `--dry-run` /
`--limit=N`) walks every one of those tables for rows that have a URL but no linked asset,
downloads each URL, and submits it through this pipeline (owner = the row's natural owner — brand
owner / creator / reviewer / the user — falling back to the oldest admin for hero slides and
collections). Idempotent and resumable via the `NULL` FK filter, batched with a pause and an
ingest back-pressure wait. Run it once per environment after deploy against a running API (it
enqueues; the API's workers process).

**Why a new `ImageProcessingAsset` Prisma model instead of reusing `shared/storage`'s
`StorageProvider`.** `shared/storage`'s `StorageProvider` (`upload`/`delete` only) is shaped for
synchronous "upload a file, get a URL back" use — it has no `get()`, no opaque-key contract, and no
concept of a job whose result arrives later. The pipeline's `StorageAdapter` (put/get/delete/
exists/getSignedUrl, keyed) is a different interface for a different concern (a queue needs to
_read back_ originals/intermediates to hand to the next stage) — this is a deliberate, stated
non-duplication decision, not an oversight of "reuse before creating."

**Priority tier is resolved server-side from the JWT's role plus a fresh `User` row read**
(`role`, `isCreator`, `creatorStatus`), not trusted from the client. `ADMIN` → `bulkAdmin`;
`isCreator && creatorStatus === "APPROVED"` → `paidCreator`; everyone else → `standard`. This one
extra `findUniqueOrThrow` per upload is the cost of not trusting a client-supplied priority value
for something that affects queue fairness.

**Idempotency is enforced at two layers that agree with each other.** The DB has a
`@@unique([ownerId, checksum])` constraint, and BullMQ's own job IDs are `stage + sha256(checksum)`
(see the package README) — so a duplicate upload from the same user is caught before a second DB
row or a second job is ever created, and a retried enqueue for an already-queued checksum is a
no-op at the BullMQ layer even if the DB check somehow raced.

**Bull Board is mounted at `/internal/queues`, guarded by `requireCoFounder`**
— explicitly not a public route. It's the operational surface for inspecting stuck jobs / manually
retrying dead-lettered ones; anyone able to reach it can see job payloads (including
`ownerId`/`checksum`), which is why it isn't just "internal-only by convention" but actually
auth-gated the same way every other admin-only surface in this codebase is.

## Perceptual hash

`image-processing.perceptual-hash.ts` computes a 64-bit difference hash (dHash) for every upload in
`submitUpload`, from the buffer that was just read for validation: auto-rotated, grayscale, resized
to 9x8, one bit per row for "left pixel brighter than right neighbour". It is stored as a signed
`BIGINT` in `perceptual_hash` so Postgres can XOR two hashes and `bit_count` the result. The
pipeline has no per-feature asset kind, so every upload is hashed; only creator looks read the
hash (duplicate-image check in `../creator-looks`). A hashing failure is logged and leaves the hash
null; the upload still succeeds. Assets uploaded before this feature, and a re-upload that reuses
an existing asset by checksum, keep whatever hash they already have.

- **Deleting unreferenced assets.** `imageProcessingService.deleteUnreferencedAssets(assetIds)` (used by the muse application photo retention sweep) deletes an asset row only when no table references it by id; the check is part of the delete's `where`, so a late reference cannot race it. Output files are content-addressed by checksum and shared between owners, so the stored files are removed only when no other asset row has the same checksum. A file deletion failure is logged and does not stop the sweep.

## Not yet built (known gaps)

- **Small-image waste.** Avatars render at 18–112px but the pipeline's smallest variant is 320px,
  so linking them produces four oversized variants each for a barely-visible LQIP win. They're
  wired for consistency (one code path for every image) and because content-addressed dedup +
  avif/webp conversion still help a little, but a future `qualityTier` with a smaller breakpoint
  set for avatar-shaped images would be the right optimisation.
- **`PostCarousel` and `SeenOnCreators`** still render plain `<img src>` — the feed post and
  seen-on-creators responses only expose `image` for the first photo, not the full `images[]`
  array. Cart / order line-item thumbnails likewise use the stored URL snapshot rather than
  resolving the product's current asset.
- **Reprocessing a failed asset.** Today, if `(ownerId, checksum)` already has a row, a duplicate
  upload always returns the existing row as-is — including a `failed` one. There is no "retry this
  failed upload" endpoint yet; the dead-letter queue (Bull Board, `/internal/queues`) is where a
  human currently goes to inspect/manually requeue a permanently-failed job.
- **No real-time push for status changes.** The frontend has to poll `GET /:assetId`; wiring a
  socket event (this codebase already has a Socket.IO layer for other domains) when an asset
  reaches `completed`/`failed` is a natural follow-up, not built here.
- **Multi-instance worker topology.** See the package README's "single-instance disk topology"
  rationale — this app currently runs ingest/processing against one shared local disk. Revisit
  before running workers on more than one DO instance without a shared volume.

## Running the tests

```bash
pnpm --filter @outfiqe/api exec vitest run --project unit src/modules/image-processing
pnpm --filter @outfiqe/api exec vitest run --project integration src/modules/image-processing
```

Integration tests use the real local Postgres/Redis (via `TEST_DATABASE_URL`/`REDIS_URL`, same as
every other module's integration tests) and hit the actual HTTP routes through `testApp`/supertest
— they do not start the BullMQ workers, so they verify the producer side (route → service →
repository → enqueue) and the status endpoint's DB read, not full worker completion. Full
end-to-end pipeline completion (ingest → resize → optimize → thumbnail, against real Redis) is
covered by `@outfiqe/image-pipeline`'s own integration suite instead of being duplicated here.
