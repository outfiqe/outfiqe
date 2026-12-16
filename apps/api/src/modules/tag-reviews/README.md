# tag-reviews

## Purpose

The brand side of Brand Tag Review: a brand staffer's queue of creator product
tags awaiting a decision, and the approve / reject / revoke actions on them. The
write-path resolution that decides whether a new tag starts `PENDING` or
auto-approves lives in `../creator-looks`; this module only acts on tags that
already exist.

## Structure

- `tag-review.routes.ts` — `GET /tag-reviews` (queue, `?status=` filter), `GET /tag-reviews/pending-count` (a single number for the dashboard header/badge), `POST /tag-reviews/:id/approve`, `POST /tag-reviews/:id/reject` — all `requireAuth` + `requireRole(BRAND_OWNER)` and, in the service, `requireBrandAccess(userId, BrandPermission.TAG_REVIEWS_MANAGE)`; writes rate-limited per user. Plus `GET /tag-reviews/metrics` — `requireAuth` + `requirePlatformAccess` (the one admin-only route in this file), the §12 funnel rollup for the admin "Tag reviews" page.
- `tag-review.controller.ts` — request/response glue only.
- `tag-review.service.ts` — resolves the caller's brand memberships, guards the state transition (`#lib/tag-review.utils.js`), stamps the reviewer, publishes the domain event, and re-runs `productService.recountWornBy` when a tag's counted-ness changes. `applyTagApproval` / `applyTagRejection` are the shared transition paths (transition → recount → publish `PRODUCT_TAGGED` + `PRODUCT_TAG_APPROVED`, or → publish `PRODUCT_TAG_REJECTED` / `_REVOKED`). `applyTagApproval` is called by both the brand's `approveTag` and the SLA sweep (tagging the event `auto` for every source other than `BRAND`); `applyTagRejection` by both the brand's `rejectTag` and `takeDownTagAsPlatform` (the entry point `../tag-reports` calls when a platform reviewer removes a reported tag — it loads the tag via `findTagForTransition` and no-ops if it's no longer live).
- `tag-review.repository.ts` — `tagReviewRepository`, the object the service imports, with the queue and metrics repositories spread in: `findReviewableTag` (a single tag, only if its product's brand is one the caller is a member of), `findTagForTransition` (a tag by id with the fields an event payload needs — for the platform takedown path), `transitionTag` (conditional — see "Concurrent approve/reject" below), `trustCreator` (upsert into `BrandTrustedCreator`), `listMemberBrandIds`, `listSlaEligibleTags` / `listBrandBacklogs` (the two scheduled-job reads).
- `queue/queue.repository.ts` — `tagReviewQueueRepository`: the keyset-paginated queue (`submittedAt` desc) and `countPending`. `resolveQueueSignals` annotates each page of queue rows with `isVerifiedBuyer` (creator has a settled on-platform purchase of that exact product) and `isTrustedCreator` (an explicit `BrandTrustedCreator` row) — two batched queries over the page's distinct creators/products/brands, not per row.
- `metrics/metrics.repository.ts` — `tagReviewMetricsRepository`: `getMetrics` (raw-SQL `percentile_cont` for the per-policy review latency and time-to-first-shoppable, plus the source/reason mixes, the stuck-`APPROVAL_REQUIRED` count, the report totals, and the `overview` trend fields for the admin dashboard's top strip — see "The overview trend" below — one `Promise.all` of small aggregates, each its own named `fetch…` helper).
- `metrics/metric-tags.repository.ts` — `tagReviewMetricTagsRepository`: `listMetricTags`, the tags behind each number on the admin page. One raw query, a filter and sort per view (`buildViewDefinition`), keyset paging on the sort value and id, and the matching total.
- `metrics/metrics.sql.ts` — the time windows and SQL pieces both metrics repositories must agree on (when a tag was approved, whether its look still counts).
- `tag-review.jobs.ts` — `runTagReviewSlaSweep` (auto-approves tags left `PENDING` past `TAG_REVIEW_SLA_DAYS` under a policy that doesn't require a per-tag decision — `OPEN` / `TRUSTED_ONLY`; an `APPROVAL_REQUIRED` brand's tag never auto-approves) and `runTagReviewReminderDigest` (publishes `TAG_REVIEW_REMINDER_DUE` per brand whose backlog has tags older than `TAG_REVIEW_REMINDER_MIN_AGE_HOURS`). Both are composed into `apps/api/src/jobs/scheduled-jobs.ts`'s `INTERVAL_JOBS`; the logic lives here, `src/jobs/` only lists them.
- `tag-review.constants.ts` — the SLA window, reminder-digest cadence/threshold, and the success messages the controller sends.
- `tag-review.errors.ts` — `tagReviewErrors`, the module's client-facing errors in one place.
- `tag-review.schemas.ts` / `tag-review.types.ts` — Zod validation and DTO shapes.

## Funnel

**User-facing:** a brand owner opens the tag-review queue in their dashboard, sees each waiting tag (the look photo, the creator, the product, the size), and approves or rejects it — with a reason on a rejection. Approving optionally also marks the creator trusted so their future tags skip the queue.

**Technical:** `apps/web` brand dashboard → `tagReview.routes` → `tagReview.controller` → `tagReview.service` → `tagReview.repository` → Postgres. Approve/reject publish `PRODUCT_TAG_APPROVED` / `PRODUCT_TAG_REJECTED` / `PRODUCT_TAG_REVOKED` (and, on approve, `PRODUCT_TAGGED` so `xp` awards the tag XP the same way an auto-approved tag already does).

**Background:** the scheduler runs `runTagReviewSlaSweep` (auto-approve past the SLA window, same event path as a brand approve but `auto: true`) and `runTagReviewReminderDigest` (publish `TAG_REVIEW_REMINDER_DUE` per brand with a standing backlog) on the intervals in `tag-review.constants.ts`.

## Non-obvious rationale

**A tag's approval time is `COALESCE(reviewed_at, submitted_at)`, never `reviewed_at` alone.** Tags approved automatically when posted have no `reviewed_at`. Filtering on `reviewed_at` left them out, which made "Manual review rate" read 100% whenever a brand had reviewed anything and understated the earlier `tagsLive` total. Use `TAG_APPROVED_AT_SQL`.

**Tags on deleted looks are left out of every metric and every list.** Shoppers can't reach them, and a card's number has to equal the list it opens. Use `LOOK_IS_LIVE_SQL`.

**`GET /tag-reviews/metrics/tags` sorts on a computed value, so it can't use an index for the sort.** Slowest-first needs the difference between two timestamps, which is why it is raw SQL rather than a Prisma `orderBy`. We accept sorting the matching rows on each request: this is an admin page behind `platformGuards.reviewsModerate`, the filter on `review_status` narrows the rows first, and it pages with a keyset. A cursor that doesn't parse restarts from the first page, because its values go into the query as typed parameters.

**The overview trend (`GET /tag-reviews/metrics`'s `overview` field) is computed live, this-7d-vs-prior-7d, with no snapshot table.** `getMetrics` adds three more `FILTER (WHERE ...)`-scoped aggregates to its existing `Promise.all`, keyed off two cutoffs (`trendCutoff` = now − 7d, `trendPriorCutoff` = now − 14d):

- `tagsLive` is a **stock** metric (a running total) — `value` is `COUNT(*) WHERE review_status = 'APPROVED'` right now; `previousValue` is the same count restricted to `reviewed_at <= trendCutoff` (an approximation of "how many were live 7 days ago" — a tag later revoked after being live back then would undercount, which is an accepted simplification rather than building a real point-in-time snapshot for one trend arrow).
- `manualReviewRatePercent` and `medianTimeToLiveHours` are **flow** metrics — both `value` and `previousValue` are computed _within_ their respective 7-day windows (`reviewed_at >= trendCutoff` vs. `reviewed_at >= trendPriorCutoff AND < trendCutoff`), not cumulative-to-date. Mixing stock and flow semantics on the same field would produce a misleading delta, so the two kinds are computed differently on purpose.
- `toPeriodTrend` returns `deltaPercent: null` whenever `previousValue` is `null` or `0` — a real "no prior data" or "started from zero" case that the frontend renders as "not enough history yet" rather than a fabricated ±∞% or `NaN`.
- This was a deliberate call over adding a snapshot table (the pattern `platform-metrics`'s `OrgActivityRollup` uses): a brand-new snapshot table would show empty history for the first two weeks after shipping, and `creator_look_products` already has the timestamps needed to compute a real trend immediately with no migration.

**Concurrent approve/reject on the same tag now conflicts instead of racing.** `transitionTag` used to be a plain `prisma.creatorLookProduct.update({ where: { id } })` — nothing tied the write to the row's state at read time. Two overlapping requests against the same `PENDING` tag (two brand-dashboard tabs, or a brand action landing mid-SLA-sweep) could both pass `requireReviewableTag` + `canTransitionTagReview` before either wrote, then both write: whichever request's `update` committed last silently won, both callers got a `200`, and both sets of side effects (recount, domain events, trust-creator upsert) fired even though only one business outcome should have stuck. Reproduced with a real integration test — `Promise.all([approve, reject])` against a freshly-seeded pending tag returned `[200, 200]` before the fix (`tag-review.integration.test.ts`, "Concurrent tag review decisions"). Fixed by making `transitionTag` a conditional `updateMany({ where: { id, reviewStatus: fromStatus } })` that returns whether it actually matched a row; `applyTagApproval`/`applyTagRejection` now return that boolean instead of assuming success, skip the recount/event-publish step entirely when it's `false` (so a losing request can never trigger a partial side effect), and `approveTag`/`rejectTag` turn a lost race into a `409 TAG_REVIEW_ALREADY_RESOLVED` — a clear "someone already reviewed this, refresh" instead of a silent no-op or a corrupted final state. `runTagReviewSlaSweep` treats a losing race (a brand acted on the tag a moment before the sweep reached it) as a skip, not a crash: it counts only the tags it actually flipped and keeps processing the rest of the batch, so one raced tag can't abort auto-approval for the whole sweep run. The transition map (`canTransitionTagReview`) itself was already correct — this was purely a missing DB-level guard on top of it.

**Reject and revoke are one endpoint (`POST /:id/reject`), not two.** The transition map (`canTransitionTagReview`) already allows `REJECTED` from both `PENDING` and `APPROVED`; the service reads the tag's prior state to decide which event to publish (`PRODUCT_TAG_REJECTED` for a pending tag, `PRODUCT_TAG_REVOKED` for a live one — they carry different notification copy) and whether to decrement `wornByCount`. A brand UI can still label the button "Reject" in the queue and "Remove" on a live tag; the API doesn't care.

**A rejected tag can't be re-approved by the brand.** `canTransitionTagReview` only allows `REJECTED → PENDING`, and that edge is the creator re-requesting via a look edit (`../creator-looks`). A brand that rejected by mistake tells the creator to request again. This matches the PRD's transition table; a brand-side "undo" is a possible later addition.

**Scoping is by `BrandMembership`, and a wrong id is a 404, not a 403.** `findReviewableTag` filters on `product.brandId IN <the caller's member brand ids>`, so a tag for another brand's product simply isn't found — the caller can't tell whether the id exists. Same probe-resistance as `../creator-looks`'s owner-scoped routes.

**`approvalSource` is set to `BRAND` on a brand approve, `SLA` on the sweep, and cleared to `null` on reject.** It records who made the call — a human, a policy, or the SLA sweep — see the `TagApprovalSource` values and `../creator-looks/README.md`.

**The SLA sweep only touches policies where a per-tag brand decision was never the point.** `OPEN` and `TRUSTED_ONLY` tags that fell through to `PENDING` (an untrusted creator, mostly) auto-approve after the window so a silent brand doesn't strand a creator's tag forever. `APPROVAL_REQUIRED` means the brand explicitly wants to see every tag — the sweep leaves those pending indefinitely, and the reminder digest is what nudges the brand instead.

**The reminder digest is a domain event (`TAG_REVIEW_REMINDER_DUE`), not a direct notification write.** The job computes per-brand backlog counts and publishes; `../notifications` owns fan-out to brand members and the grouped, count-refreshing `PRODUCT_TAG_REVIEW_REMINDER` row. Keeps this module free of notification-recipient logic, same boundary as every other producer.

**The queue signals (`isVerifiedBuyer` / `isTrustedCreator`) are advisory, not gates.** They're the two facts a brand most wants when deciding on a tag — "did they actually buy it" and "have I already vouched for them" — surfaced as badges in the dashboard. They don't change what's in the queue: a tag is only pending because no auto-approval rule caught it, so a "trusted" flag on a pending item just means the brand is on `APPROVAL_REQUIRED`, and a "verified buyer" flag means `autoApproveVerifiedBuyers` is off. `isTrustedCreator` is the explicit `BrandTrustedCreator` row only, not `../creator-looks`'s fuller "trusted" definition (prior approved tag, CreatorLink, attributed sale) — the brand cares whether _they_ trusted this creator, not whether history would have.

**The public "report this tag" endpoint, the counterfeit escalation, and the repeat-infringer counter live in `../tag-reports`, not here.** This module only publishes the reject/revoke events; `tag-reports` consumes `PRODUCT_TAG_REJECTED` / `_REVOKED` and escalates a `COUNTERFEIT_SUSPECTED` reason. The one hook back into this module is `takeDownTagAsPlatform`, called by `tag-reports` when a platform reviewer pulls a reported tag. `PATCH /brands/me` gaining `tagReviewPolicy` / `autoApproveVerifiedBuyers` lives in `../brands`, not here.

## Hidden muses

The brand review queue and its pending count leave out tags on looks of an account that is not
`ACTIVE`. They come back when the account does.

## Brand activity log

A brand's approval or rejection is recorded in the brand activity log (`TAG_APPROVED`, `TAG_REJECTED`; see `../brand-activity/README.md`) in the same transaction as the status change. `applyTagApproval` and `applyTagRejection` take an optional `recordActivity` callback that runs inside that transaction only when the transition applied, so the SLA auto-approval job and the platform takedown (no brand actor) write no entry, and a lost approve/reject race writes one entry. Entries hold the tag id, the status change, the rejection reason code and whether the muse was trusted; never the rejection note or any muse detail.
