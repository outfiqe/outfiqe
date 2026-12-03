# Muse Applications

## Purpose

The application a shopper fills in to become a muse (creator). It replaces the old one-click
`POST /creators/apply`: the applicant now explains who they are, proves their style either with a
public social profile or with outfit photos, accepts the muse terms, and then waits for review.

## Structure

- `muse-application.routes.ts` — `POST /` (submit, rate limited), `GET /me`, `PATCH /me`,
  `POST /me/withdraw`. Mounted at `/api/muse-applications`.
- `muse-application.controller.ts` — reads the validated request and the signed-in user, calls the
  service, sends the response envelope.
- `muse-application.service.ts` — the rules: eligibility, terms version, cooldown, one active
  application, social profile normalization and claim check, photo ownership and usability.
- `muse-application.repository.ts` — Prisma access. Every status change is one transaction that also
  writes a `MuseApplicationEvent` row and keeps `users.creator_status` in step.
- `muse-application.schemas.ts` — Zod bodies. Submit is a discriminated union on `method`.
- `muse-application.types.ts`, `muse-application.utils.ts` — record and public response shapes,
  `resolveApplyBlock` (why a user can or cannot apply) and the public mapper.
- `muse-application.constants.ts`, `muse-application.errors.ts` — active statuses, rate limit
  settings, block reasons and the errors this module raises.
- `muse-application.integration.test.ts` — end-to-end tests through `testApp` and a real test DB.

Limits, the style interest list, the terms version and `normalizeMuseSocialProfile` live in
`packages/utils/src/muse-application` so the web and admin apps share them.

## Funnel

**User-facing:**

1. A signed-in shopper opens the application and picks a method: link a public social profile or
   upload 3 to 5 outfit photos.
2. They describe themselves, pick style interests, tick four required confirmations and send it.
3. The application sits in review. If the team asks for more information, the applicant edits and
   sends it back. They can withdraw at any time while it is in review.
4. A rejection carries a reason and a waiting period before they can apply again.

**Technical:**

routes (`requireActiveAuth` → Zod validation → rate limit) → controller → service → repository →
Postgres. Submit creates the application, its images, the first event and sets
`users.creator_status = PENDING` in one transaction.

## Non-obvious rationale

- **`creator_status` and the application status move together.** Many gates read
  `users.creator_status` / `is_creator`, so submit sets `PENDING` and withdraw resets to `NONE`
  inside the same transaction as the status change. Approval and rejection (admin side) must do the
  same. The old admin `POST /creators/:userId/approve|reject` endpoints do not touch applications yet.
- **Atomic status changes.** Edit and withdraw claim the row with `updateMany` filtered on the
  expected status, so a concurrent admin decision cannot be overwritten.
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
- **`reapply_allowed_at` is written by the admin reject flow** (next chunk); the cooldown length is
  `MUSE_REAPPLY_COOLDOWN_DAYS`.
- **Internal notes and events are never returned to the applicant**, and neither is who decided.

## Follow-ups

- Admin review endpoints (start review, request more info, approve, reject, internal notes) and email
  or notification on each transition.
- Web application form and admin review UI.
