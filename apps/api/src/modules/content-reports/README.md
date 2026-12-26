# content-reports

## Purpose

Trust & safety on the `/explore` feed: a public "report this" path for a viewer who spots spam,
harassment, or worse on a creator's look, an outfit build, or a comment on either, landing in one
platform-staff review queue. Also the intake for the moderator-initiated takedowns built into
`../creator-looks` (`creatorLookService.removeReportedLook`/`removeReportedComment`), `../outfits`
(`outfitSocialService.removeReportedBuild`/`removeReportedComment`,
`outfitPhotoService.removeReportedPhoto`) and `../products` (`productRepository.reject`) — resolving
a report with `REMOVE_CONTENT` runs those owning-module removals inside the resolution transaction
rather than re-implementing the takedown here.

This README also documents the shared automatic content check
(`src/shared/utils/content-check.utils.ts`, word lists in
`src/shared/constants/content-check.constants.ts`), since it is the other half of trust & safety.
See "Automatic content check" below.

## Structure

- `content-report.routes.ts` — `POST /content-reports` (public: `optionalAuth`, per-IP rate limit),
  `GET /content-reports` + `GET /content-reports/open-count` (`requireAuth` + `requirePlatformAccess`
  — coarse, same as `../tag-reports`), `POST /content-reports/:id/resolve` (same coarse gate at the
  route; the fine-grained `platform:content:moderate` check happens inside the service, only when
  the resolution is `REMOVE_CONTENT`).
- `content-report.controller.ts` — request/response glue; pulls `req.ip` / `user-agent` for the
  submit path.
- `content-report.service.ts` — `submitReport` (drops bot traffic silently, 404s a target that's
  already been removed), `listReports` / `countOpen`, and `resolveReport` — on `REMOVE_CONTENT` it
  first explicitly checks
  `platformAccessService.principalHasPermission(principal, CONTENT_MODERATE_PERMISSION_KEY)` itself
  (a clear 403 if missing); it then resolves the report, writes its moderation record, removes the
  content and bumps the target author's `contentFlagCount` in one transaction, and only after the
  commit records the `content-report.resolved` platform audit entry and runs the removal's
  after-commit effect (its audit entry, and for a drop the worn-by recount).
- `content-report.repository.ts` — Prisma queries: `findReportableTarget` (branches on
  `ContentReportTarget` since a look and a comment live in different tables — there's no single
  polymorphic relation Prisma can join), `create`, `countOpen`, the keyset-paginated `listForAdmin`
  (batches a second lookup per target type — `hydrateLookTargets`/`hydrateCommentTargets` — rather
  than N+1 per row), `findResolvableReport`, `markResolved`, `resolveWithModerationRecord` (the transaction), `incrementUserFlagCount`.
- `content-report.schemas.ts` / `content-report.types.ts` — Zod validation and DTO shapes.

## Funnel

**User-facing:** a viewer on `/explore` sees a post or comment that looks like spam, harassment, or
worse, opens its menu, picks Report, chooses a reason, optionally adds a note. Nothing changes on
the post — it stays live — but a row lands in the admin **Content reports** queue. Platform staff
review each report in context (target preview, reporter, the author's prior-removal count) and
either dismiss it or remove the content, at which point the author is on the hook the same way any
direct admin takedown works.

**Technical:** `POST /api/content-reports` → `contentReport.controller` →
`contentReport.service.submitReport` → `contentReport.repository.create`.
`POST /api/content-reports/:id/resolve` →
`contentReport.service.resolveReport` → (`REMOVE_CONTENT` only)
`platformAccessService.principalHasPermission` (explicit 403 if it fails) →
`contentReport.repository.resolveWithModerationRecord` (one transaction: guarded
`updateMany ... WHERE status = OPEN`, a 409 when it matches nothing, then the
`moderationRecord` insert, then for `REMOVE_CONTENT` the owning module's `removeReported*` with the
transaction client, then `contentReport.repository.incrementUserFlagCount` when the target has an
author) → `platformAudit.record` → the removal's after-commit effect.

## Non-obvious rationale

**No single polymorphic `Target` relation.** `ContentReport.targetId` is a loose reference —
`CreatorLook` and `CreatorLookComment` are separate tables with no shared parent Prisma can join
against. `findReportableTarget` and the two `hydrate*Targets` batch-lookups in the repository branch
on `targetType` instead; this mirrors how `notification.targets.ts` already resolves a notification's
target without a real foreign key, and keeps `listForAdmin` at two extra queries per page (one per
target type actually present), not one per row.

**The route-level gate is coarse for every action, including resolve.** A route-level
`requirePlatformRole` can't express "coarse access for DISMISS, `platform:content:moderate` only for
REMOVE_CONTENT" on the same endpoint — the same limitation `product-reviews` already documents for
its own owner-or-admin split. The fine-grained check moved into the service, and deliberately throws
its own explicit 403 (`platformAccessService.principalHasPermission`) rather than only relying on
`creatorLookService.remove`'s internal check, which 404s a non-owner/non-moderator to avoid leaking a
post's existence to an outsider — the wrong error for a staffer who is already looking straight at
the reported content in the queue.

**A report never auto-hides anything.** Reporting is unauthenticated and rate-limited but still
abusable; content only comes down when a platform reviewer with `platform:content:moderate` decides
so. Same posture `../tag-reports` already documents for tag takedowns.

**`User.contentFlagCount` is bumped only on a `REMOVE_CONTENT` resolution**, mirroring
`tagCounterfeitFlagCount`'s exact "repeat-offender signal, not an enforcement lever" rationale — it
doesn't gate anything in v1.

**A logged-in staff or rider account can't file a public report — staff already have direct moderation
tools.** `submitReport` runs the shared `assertCanEngage` guard (`#lib/engagement-guard.utils.js`)
against `reporterUserId`, but only when one is present — an anonymous report (`reporterUserId`
`undefined`) is untouched, since the public/unauthenticated reporting path is intentional and
shouldn't require a login. An admin hitting this gets a 403 with an explanation instead of a
confusing "reported" toast for an action platform staff shouldn't need; the web report affordance
is hidden entirely for an admin viewer rather than left to error.

**Resolving a report whose target was already removed another way still succeeds.** `resolveReport`
re-checks `findReportableTarget` before attempting a takedown; if the content is already gone (e.g. a
different moderator deleted it directly moments earlier), it marks the report `ACTIONED` with
`contentRemoved: false` instead of throwing the `LOOK_NOT_FOUND`/`COMMENT_NOT_FOUND` that
`creatorLookService` would otherwise raise. The moderation record notes this as
`targetExisted: false`.

**The decision and the takedown commit together.** The report update, its immutable moderation
record, the content removal and the author's flag count share one transaction, guarded by
`status = OPEN`, so two moderators resolving at once get one success and one 409, and a failed
record insert or a failed removal leaves the report open and retryable. Work that must not run
inside a transaction (platform audit entries, worn-by recounts) is returned by each removal as an
`AfterCommitEffect` and runs once the transaction has committed; `platformAudit.record` does not
take a transaction client and never throws. The permission check for removal happens once in
`resolveReport`, so the `removeReported*` methods do not repeat it. See `../moderation-records`.

**Five target types, one queue.** `ContentReportTarget` covers `CREATOR_LOOK`,
`CREATOR_LOOK_COMMENT`, `OUTFIT_BUILD`, `OUTFIT_BUILD_COMMENT` and `OUTFIT_PHOTO`.
`findReportableTarget` and the admin list's hydrate step branch on the type; each preview carries
`lookId` or `outfitId` so the admin queue links to the right page. A build's "author" is its owner;
a build photo's author is the person who added it. Only shared or public, not-removed builds (and
their photos) can be reported.

**The database also defines a `PRODUCT` target and a `COUNTERFEIT` reason.** The public submit
schema does not accept either, so no report of that kind can be created through this module.

## Source, the report hold and system reports

**Source.** `ContentReport.source` is `USER` for public submissions and `SYSTEM_DUPLICATE_IMAGE`
for reports opened by the platform itself (no reporter). The admin list returns `source` on every
item and, for look targets, the look's `discoveryStatus`.

**Duplicate-image reports.** When a new look matches another account's image
(see `../creator-looks`), the look is created `HELD_REVIEW` and a system report
(`INTELLECTUAL_PROPERTY`, note naming the matched look) is inserted in the same transaction.
`INTELLECTUAL_PROPERTY` was reused rather than adding a reason: the moderation outcome (staff decide
whether it is a stolen photo) is the same, and the note and `source` carry the specifics.

**Report threshold.** `REPORTS_BEFORE_REVIEW_HOLD = 3` distinct reporters with OPEN reports on a
look move it to `HELD_REVIEW` (never removed). A reporter is `reported_by_id`, or the hashed IP for
anonymous reports; the same identity reporting repeatedly counts once, and system reports have no
identity so they never count. Only `ELIGIBLE` and `HELD_NEW_ACCOUNT` looks are held, so a
`SUPPRESSED` look is never overridden. The report insert, the count and the hold run in one
transaction that first locks the look row (`SELECT ... FOR UPDATE`), so concurrent reports
serialise and the third one always sees the first two.

**Resolution.** Dismissing a report on a `HELD_REVIEW` look recounts the remaining open reporters
inside the resolving transaction (with the same row lock). Below the threshold the look is
released to the status a fresh post by that author would get (`ELIGIBLE`, or `HELD_NEW_ACCOUNT`
while the author is still new or restricted). `REMOVE_CONTENT` keeps its existing behaviour, and
after a removal the author's upheld violations are re-evaluated (see `../moderation-records`).

## Automatic content check

`assertContentAllowed(text)` refuses text with `422 CONTENT_NOT_ALLOWED` and a `reason` of:

- `BLOCKED_TERM` — a word from `BLOCKED_TERMS` (English, and Nepali in both Devanagari and
  romanised spelling), matched as whole words after lowercasing, stripping accents and undoing
  look-alike characters (`sh!t`, `b1tch`), with plural endings.
- `CONTACT_DETAILS` — a Nepali phone number or an email address.
- `EXTERNAL_LINK` — a link to any site except Outfiqe.
- `REPEATED_CHARACTERS` — the same character more than seven times in a row.

It runs on look captions (create and edit), look comments and replies, build comments, and a
build's title when the build is made public or renamed while public.

**Why whole words, not substrings.** Substring matching blocks innocent words that happen to
contain a blocked one. Matching whole words after normalising catches the common dodges without
that. Words with an innocent everyday meaning (for example "bhalu", which also means bear) are
left off the list for the same reason.

**Why contact details and links are refused.** Sellers and scammers use comments and public
titles to move buyers off the platform, where Outfiqe can't protect them. This applies to
everyone, brands included.

**It is a first filter, not moderation.** It only reads text; photos are not checked. Anything it
misses is reported and reviewed through the queue above.

## Product reports

- `PRODUCT` is a reportable target while the product is approved and not deleted. `COUNTERFEIT` is
  accepted only for products.
- Upholding a product report rejects the product, which takes it off the storefront and keeps the
  record, and writes a platform audit entry.
- A product's author in the queue is its brand: there is no handle, and no account's flag count
  changes.
