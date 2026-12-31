# Muse Applications

## Purpose

The one-step application a shopper sends to become a muse (creator), and the staff review of it. It
replaces the old one-click `POST /creators/apply` and the old `POST /creators/:userId/approve|reject`
queue: the applicant accepts the muse terms (and may add a short note), then waits for a staff
decision. Applying is open only to members who meet the eligibility thresholds or whom staff invited,
and staff judge the application by the applicant's Outfiqe profile and the eligibility snapshot frozen
at submission. There is no social profile, photo or long-form answer: those methods (and their
columns, enum values and rows) remain only for applications sent before they were retired.

## Structure

- `muse-application.routes.ts` — applicant side: `POST /` (submit, rate limited), `GET /eligibility`
  (rate limited), `GET /me`, `PATCH /me`, `POST /me/withdraw`. Staff side (`platformGuards.creatorsRead`
  for reads, `creatorsManage` for writes): `GET /`, `GET /:id`,
  `POST /:id/start-review|approve|reject|request-info|reopen|notes`, and the invites
  `GET /invites`, `GET /invites/counts` (invitations per status; both take an optional `q` that
  matches the invited member's name or username), `POST /invites`, `DELETE /invites/:id`. Mounted at `/api/muse-applications`. The
  `/eligibility`, `/me` and `/invites` routes are registered before `/:id`.
- `muse-eligibility.service.ts`, `.repository.ts`, `.utils.ts`, `.schemas.ts`, `.constants.ts` — the
  eligibility check. The repository holds the raw SQL (qualified views, active weeks, reviewer
  signals), `evaluateEligibility` in utils is the pure rule, the schemas define the result, the cached
  metrics and the frozen submission snapshot (types come from `z.infer`).
- `muse-eligibility.notice.ts` — the daily `muse-eligibility-notice` job (wired in `jobs/scheduled-jobs.ts`):
  finds members who may now qualify, evaluates them live, claims the one-time notice and announces it.
- `muse-invite.*.ts` — staff invitations to apply: routes are in `muse-application.routes.ts`,
  `muse-invite.controller.ts`, `muse-invite.service.ts` (checks, audit, notification),
  `muse-invite.repository.ts`, `muse-invite.schemas.ts`, `muse-invite.utils.ts` (status and view mapper).
- `muse-application.controller.ts` — reads the validated request and the signed-in user, calls the
  service, sends the response envelope.
- `muse-application.service.ts` — the rules: eligibility gate, terms version, cooldown, one active
  application.
- `muse-application.repository.ts` — Prisma access. Every status change is one transaction that also
  writes a `MuseApplicationEvent` row and keeps `users.creator_status` in step.
- `muse-application.schemas.ts` — Zod bodies. Submit is `{ introduction?, termsVersion, acceptsTerms, marketingOptIn? }`; the edit after a more-info request is `{ introduction }`.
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

The note limit, the terms version and the labels used to render legacy applications live in
`packages/utils/src/muse-application` so the web and admin apps share them. So do the cooldown
(`MUSE_REAPPLY_COOLDOWN_DAYS`), the reopen window (`MUSE_REOPEN_WINDOW_DAYS`), the photo retention
period (`MUSE_APPLICATION_PHOTO_RETENTION_DAYS`) and the decision message / internal note length limits.

## Funnel

**User-facing:**

1. A signed-in shopper sees their progress towards the requirements (`GET /eligibility`). Once they
   are eligible, or staff invited them, the path-to-muse page shows "Apply to become a muse".
2. A short confirm asks them to accept the muse terms and offers an optional note ("Anything you'd
   like the team to know?") and an optional, unticked marketing opt-in. "Send application" submits it.
3. They get a "we received your application" email. The application sits in review. If the team asks
   for more information, the applicant gets an email and a bell notification linking to
   `/muse/apply`, where they can edit the note and send it back. They can withdraw at any time while
   it is in review.
4. Approval makes them a muse (email plus the usual welcome in the bell). A rejection carries a
   reason (emailed) and a waiting period before they can apply again.

**Staff:** open the queue (oldest submission first), open an application (the detail links the
applicant's Outfiqe profile and shows the eligibility snapshot frozen at submission and the optional note), optionally start review, leave internal notes, then
approve, reject with a reason, or ask for more information. Staff can also invite a member to
apply from outside the thresholds (creator outreach); the member gets a bell notification and an
email. Meeting the numbers never approves anyone: staff can still reject. A rejection
made by mistake can be reopened for a limited time.

**Technical:**

routes (`requireActiveAuth` → Zod validation → rate limit) → controller → service → repository →
Postgres. Submit re-computes eligibility live (never from the cache), refuses with 403 `MUSE_NOT_ELIGIBLE`
unless the member is eligible or has an active invite, then creates the application, its images,
the first event (method is always `ON_PLATFORM`), the eligibility snapshot, consumes the invite and sets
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
- **Retired methods stay readable.** `SOCIAL_PROFILE` and `OUTFIT_PHOTOS` applications, the social
  columns, `muse_application_images` and the two partial unique indexes remain for historical rows;
  only reads, review and the retention job touch them. New rows and edits never write them. The
  social-profile-claim index can still block reopening a legacy application (`REOPEN_BLOCKED`).
- **The applicant note lives in `introduction`.** New applications store the optional note in the
  existing `introduction` column (empty string when none) and write `""` / `[]` / null to the other
  answer columns (`why_muse`, `style_interests`, `content_experience`, `preferred_channel`), which
  are NOT NULL or legacy-only; no migration was needed.
- **One acceptance covers the stored consents.** The applicant ticks one box (muse terms, accurate
  application, staff may review their profile and activity). The API stamps the four consent
  timestamps from it; the marketing opt-in is a separate optional box (default `false`); `marketing_opt_in_at` is stamped only when ticked, and it does not bump the terms version.
- **Legacy applicants were reset.** The migration sets `creator_status = NONE` for users left
  `PENDING` by the one-click flow, since there is no application behind them. They reapply with the form.
- **`reapply_allowed_at` is written by the reject action**; the cooldown length is
  `MUSE_REAPPLY_COOLDOWN_DAYS`. Reopening clears it.
- **Internal notes and events are never returned to the applicant**, and neither is who decided.

- **Eligibility rules** (all must hold; thresholds are platform settings under "Muse Eligibility",
  defaults in `platform-settings.registry.ts`): followers >= `minFollowers` OR qualified views >=
  `minQualifiedViews` in the last `qualifiedViewsWindowDays`; account age >= `minAccountAgeDays`;
  looks posted in >= `minActiveWeeks` distinct weeks of the last `activeWeeksWindow`; no active
  posting restriction and no upheld (`REMOVE_CONTENT`) violation in the last `cleanRecordDays`.
  Only shopper accounts that are not already muses can be eligible.
- **Followers** use `users.follower_count`: the follow repository changes it in the same
  transaction as the follow row, so it is as trustworthy as the count shown on the profile and
  needs no extra query.
- **Qualified view** = one distinct `(look, signed-in viewer)` pair in `creator_look_views`, viewer
  not the author, viewer account `ACTIVE`, look not deleted. Counted in one SQL query supported by
  `creator_look_views (creator_look_id, created_at)`. Active weeks are `date_trunc('week')` buckets
  (UTC), so a window of N weeks can touch N + 1 calendar weeks at its edges.
- **Cache.** Only the expensive metrics (qualified views, active weeks, last violation) are cached
  per user and per window settings for 10 minutes (`CACHE_TTL.MUSE_ELIGIBILITY_METRICS`);
  followers, restriction, role, account age, invite state and thresholds are read live, so a staff
  invite or a settings change shows immediately. A cache failure is logged and falls back to a
  live compute. The submit gate never reads the cache.
- **Invited members apply on the platform too.** An invite lets a member who does not meet the
  numbers submit the same on-platform application; the invite is consumed in the submit transaction
  and the snapshot records that they were invited rather than eligible.
- **Snapshot.** `muse_applications.eligibility_snapshot` freezes the full criteria result plus
  reviewer signals (look counts, looks held or suppressed, open and upheld reports, duplicate-image
  system reports, account creation date, who invited the applicant and their note). It is validated
  with Zod when read; an unreadable or missing snapshot (applications from before this existed) reads
  as `null`.
- **Invites.** One active invite per member is a partial unique index (`used_at IS NULL AND
revoked_at IS NULL`). Expired invites still occupy that slot, so creating a new invite first
  marks the member's expired ones revoked in the same transaction. An invite is valid for
  `MUSE_INVITE_VALIDITY_DAYS` (30). Inviting is refused for members who cannot apply anyway (not an
  active shopper account, already a muse, application in review, in the reapply cooldown). Creating
  and revoking are recorded in the platform audit log; the member is told through
  `MUSE_APPLICATION_INVITED` (bell, push, email), sent after the invite is saved. The invite is consumed
  inside the submit transaction after the application row is created, so two simultaneous
  submissions lose on the active-application index (409) instead of on the invite.
- **Creator terms.** A member with an application under review (`creator_status = PENDING`) is
  not asked for the creator terms; they accepted the muse terms in the form. The terms are asked when
  the application is approved (see the policies module).

- **"You can now apply" notice.** A daily job scans verified, active shoppers who are not muses, have no
  active application, are outside a reapply cooldown, are old enough and have not been notified
  (`users.muse_eligibility_notified_at IS NULL`). A SQL pre-filter keeps only members with enough
  followers or a view on a look in the qualified-views window; each is then checked with the live
  eligibility service. Eligible members are claimed with a conditional update (`WHERE
muse_eligibility_notified_at IS NULL`), then `MUSE_ELIGIBILITY_REACHED` is published (bell + push)
  and an email is sent. If publishing fails the claim is released so the next run retries; an email
  failure is only logged. A run evaluates at most 10 batches of 100 candidates ordered by id and saves
  its position in Redis (fail-open: a lost cursor restarts from the beginning), so a backlog of
  not-yet-eligible members cannot starve later ones. The notice is one-time: a member who later
  loses and regains eligibility is not nudged again.

## Follow-ups

- Drop the retired social and photo columns and tables once the legacy applications are past
  retention (needs a migration and a data decision).
