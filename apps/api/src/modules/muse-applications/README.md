# Muse Applications

## Purpose

The application a shopper fills in to become a muse (creator), and the staff review of it. It
replaces the old one-click `POST /creators/apply` and the old `POST /creators/:userId/approve|reject`
queue: the applicant explains who they are, proves their style either with a public social profile
or with outfit photos, accepts the muse terms, and then waits for a staff decision.

## Structure

- `muse-application.routes.ts` — applicant side: `POST /` (submit, rate limited), `GET /me`,
  `PATCH /me`, `POST /me/withdraw`. Staff side (`platformGuards.creatorsRead` for reads,
  `creatorsManage` for writes): `GET /`, `GET /:id`, `POST /:id/start-review|approve|reject|request-info|reopen|notes`.
  Mounted at `/api/muse-applications`. The `/me` routes are registered before `/:id`.
- `muse-application.controller.ts` — reads the validated request and the signed-in user, calls the
  service, sends the response envelope.
- `muse-application.service.ts` — the rules: eligibility, terms version, cooldown, one active
  application, social profile normalization and claim check, photo ownership and usability.
- `muse-application.repository.ts` — Prisma access. Every status change is one transaction that also
  writes a `MuseApplicationEvent` row and keeps `users.creator_status` in step.
- `muse-application.schemas.ts` — Zod bodies. Submit is a discriminated union on `method`.
- `muse-application.types.ts`, `muse-application.utils.ts` — record and public response shapes,
  `resolveApplyBlock` (why a user can or cannot apply) and the public mapper.
- `muse-application.review.controller.ts`, `muse-application.review.service.ts`,
  `muse-application.review.repository.ts` — the staff side. The service runs the decision and then
  the side effects (approval email and `CREATOR_APPROVED`, rejection email, more-info event and
  email); the repository owns the atomic status transition, the list and detail reads, and the
  photo-reuse SQL.
- `muse-application.delivery.ts` — `runAfterCommit` and `emailApplicant`: side effects that must
  never undo a decision (errors are logged, not thrown).
- `muse-application.retention.ts` — the daily photo retention sweep, wired in `src/jobs/scheduled-jobs.ts`.
- `muse-application.constants.ts`, `muse-application.errors.ts` — active and terminal statuses, the
  allowed-from table per review action, rate limit settings, block reasons, Prisma selects for the
  review reads, and the errors this module raises.
- `muse-application.integration.test.ts` — end-to-end tests through `testApp` and a real test DB.

Limits, the style interest list, the terms version and `normalizeMuseSocialProfile` live in
`packages/utils/src/muse-application` so the web and admin apps share them. So do the cooldown
(`MUSE_REAPPLY_COOLDOWN_DAYS`), the reopen window (`MUSE_REOPEN_WINDOW_DAYS`), the photo retention
period (`MUSE_APPLICATION_PHOTO_RETENTION_DAYS`) and the decision message / internal note length limits.

## Funnel

**User-facing:**

1. A signed-in shopper opens the application and picks a method: link a public social profile or
   upload 3 to 5 outfit photos.
2. They describe themselves, pick style interests, tick four required confirmations and send it.
3. They get a "we received your application" email. The application sits in review. If the team asks
   for more information, the applicant gets an email and a bell notification linking to
   `/muse/apply`, edits, and sends it back. They can withdraw at any time while it is in review.
4. Approval makes them a muse (email plus the usual welcome in the bell). A rejection carries a
   reason (emailed) and a waiting period before they can apply again.

**Staff:** open the queue (oldest submission first), open an application, optionally start review,
leave internal notes, then approve, reject with a reason, or ask for more information. A rejection
made by mistake can be reopened for a limited time.

**Technical:**

routes (`requireActiveAuth` → Zod validation → rate limit) → controller → service → repository →
Postgres. Submit creates the application, its images, the first event and sets
`users.creator_status = PENDING` in one transaction, then sends the received email after commit.

Staff actions: routes (`requireAuth` + platform permission guard → Zod validation) → review
controller → review service → review repository. Each action is one transaction in
`runTransition`: read the current status, check it against the action's allowed-from list, claim
the row with `updateMany where { id, status }`, insert the `MuseApplicationEvent`, and apply the
user changes (`isCreator`/`creator_status`). Emails, the `CREATOR_APPROVED` event and the more-info
event happen only after the commit.

## Non-obvious rationale

- **`creator_status` and the application status move together.** Many gates read
  `users.creator_status` / `is_creator`, so submit sets `PENDING` and withdraw resets to `NONE`
  inside the same transaction as the status change. Approval and rejection (admin side) must do the
  same, and the review repository does that inside each transition's transaction.
- **Atomic status changes.** Edit, withdraw and every staff transition claim the row with
  `updateMany` filtered on the expected status, so a concurrent decision (two staff clicking, or the
  applicant withdrawing) cannot be overwritten; the loser gets 409 `APPLICATION_ALREADY_DECIDED`
  (or `INVALID_STATUS_TRANSITION` when the application is still active but the action does not
  apply to its status).
- **Decision side effects never undo the decision.** Emails and events run after the transaction
  commits through `runAfterCommit`; a failure is logged and the decision stands. A failed more-info
  or approval email therefore needs a manual nudge, which the logs make visible.
- **Reopen window.** A rejection can be reopened (REJECTED to UNDER_REVIEW, no email) for
  `MUSE_REOPEN_WINDOW_DAYS` after `decidedAt`, to undo an accidental click. The window is part of
  the claim's `where`, so it cannot race. It also refuses if the applicant became a muse some other
  way, and a unique violation (another active application, or the social profile claimed in the
  meantime) becomes 409 `REOPEN_BLOCKED`.
- **Photo retention.** Photos of REJECTED applications (from `decidedAt`) and WITHDRAWN ones (from
  `updatedAt`) are deleted `MUSE_APPLICATION_PHOTO_RETENTION_DAYS` later. Application image rows go
  first; then `imageProcessingService.deleteUnreferencedAssets` removes an asset only if nothing
  else references it by id (look, product, avatar, outfit photo and so on). Output files are
  content-addressed by checksum and shared between owners, so files are deleted only when no other
  asset row has the same checksum. The sweep runs in bounded batches.
- **Reused-photo check.** Staff see which photos also appear in another applicant's application,
  matched on `checksum` in SQL (`muse_application_images_checksum_idx`). Matches inside one user's
  own applications are ignored.
- **Notification type.** `MUSE_APPLICATION_MORE_INFO_REQUESTED` (migration
  `20261207090000_muse_application_notifications`) links to `/muse/apply`. Approval reuses
  `CREATOR_APPROVED`, which becomes the `ACCOUNT_APPROVED` welcome.
- **Two partial unique indexes** (hand-written in the migration, Prisma cannot express them) are the
  real guarantee: one active application per user, and one live claim per
  `(social_platform, social_handle)`. The service pre-checks for friendly errors; a unique violation
  from a race is mapped to the same errors.
- **No idempotency key.** `requireIdempotencyKey` only checks that a header exists and stores
  nothing, so it would not stop a double submit. The partial unique index does.
- **The server never fetches a social profile URL.** It only validates and normalizes the string
  (https only, platform host allowlist, no IP literals, localhost, ports or credentials), so there is
  no SSRF surface. Review is human.
- **Photo URLs come from the asset.** The client sends only `imageAssetIds`; the URL stored is the
  asset's `sourceUrl`, and the checksum is copied from the asset.
- **Legacy applicants were reset.** The migration sets `creator_status = NONE` for users left
  `PENDING` by the one-click flow, since there is no application behind them. They reapply with the form.
- **`reapply_allowed_at` is written by the reject action**; the cooldown length is
  `MUSE_REAPPLY_COOLDOWN_DAYS`. Reopening clears it.
- **Internal notes and events are never returned to the applicant**, and neither is who decided.

## Follow-ups

- Admin review UI. (The web application form is `apps/web/src/features/muse-application`.)
