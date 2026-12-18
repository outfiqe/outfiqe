# Brand Applications

## Purpose

Lets a prospective brand apply to sell on Outfiqe through a public form, and lets an admin
review, approve, or reject that application. Approving one provisions a `Brand` record and a
time-limited invite the brand uses to set up their account.

## Structure

- `brand-application.errors.ts` — `brandApplicationErrors`, the errors this module raises from more than one place.
- `brand-application.routes.ts` — `POST /` (public, rate-limited), `GET /` (admin, cursor-paginated,
  filterable by status), `POST /:id/approve`, `POST /:id/reject` (both admin-only).
- `brand-application.controller.ts` — reads validated request data, calls the service, sends the
  response envelope.
- `brand-application.service.ts` — business rules: only a `PENDING` application can be reviewed,
  approving creates the `Brand` + `BrandInvite` in one transaction and emails an invite link,
  rejecting emails the brand with an optional reason.
- `brand-application.repository.ts` — Prisma queries, including the `approve` transaction (brand +
  invite + application status, all-or-nothing).
- `brand-application.schemas.ts` — Zod request validation (create body, list query, id param, reject
  body).
- `brand-application.types.ts` — shared types derived from the schemas and Prisma model.
- `brand-application.integration.test.ts` — colocated integration test; exercises the routes above
  end-to-end through `testApp` + a real test database (see `apps/api/src/testing/README.md`).

## Funnel

**User-facing:**

1. A prospective brand fills out the public application form on the marketing site.
2. An admin sees it appear (as `PENDING`) in the admin panel's Brand Applications list.
3. The admin approves or rejects it. Approve emails the brand a signup invite link; reject emails
   them with an optional reason.

**Technical:**

`brand-application.routes.ts` → `brand-application.controller.ts` → `brand-application.service.ts` →
`brand-application.repository.ts` → Postgres (via Prisma). Approval additionally writes a `Brand`
and a `BrandInvite` in the same DB transaction as the status update, so a brand is never left
half-provisioned.

## Non-obvious rationale

**Agreements on the application.** While terms or a privacy policy are published, the form must
send their ids in `acceptedPolicyVersionIds` (`../policies`). They are stored on the application
with `acceptedPoliciesAt`, because the applicant has no account to attach them to yet.

- **An invite email can fail after approval.** The approval is already saved by then, and the brand has no other way in, so the admin is told when it did not send and can use Resend invite. Resending replaces the token on the same invite, so the older link stops working and the seven days start again.

- `approve` rejects (409 `ALREADY_REVIEWED`) if the application isn't `PENDING` — this guards
  against a double-click or two admins approving the same application concurrently; only the first
  request wins. The service-level check is a fast-path pre-check only; the actual guarantee is an
  atomic `updateMany({ where: { id, status: PENDING } })` inside the same transaction as the
  `Brand`/`BrandInvite` writes (`brand-application.repository.ts`) — a plain read-then-write here
  would let two concurrent `approve` calls (or a racing `approve` + `reject`) both pass the read
  and each provision its own `Brand`, so the status flip is the thing that's atomic, not just the
  earlier read.
- `approve` also rejects (409 `EMAIL_ALREADY_REGISTERED`) when the application email already
  belongs to a `User`. The brand-invite flow (`auth.registerBrand`) only ever _creates_ a new
  `BRAND_OWNER` account — there is no path to upgrade an existing shopper/creator/staff account —
  so an approval on a taken email provisions a `Brand` + `BrandInvite` that the applicant can
  never redeem. Catching it here keeps that dead brand out of the database; the admin rejects the
  application instead (the reject email carries the reason). The applicant must reapply with an
  address that isn't registered.
- The brand invite token is generated as an opaque token and only its hash is stored
  (`generateOpaqueToken`/`hashToken` from `#lib/opaque-token.utils.js`), the same pattern used for
  other invite/reset flows in this codebase — the raw token only ever exists in the outbound email.

**The place is an optional selectable location.** An application may carry a `locationId`. It runs
`locationService.resolveSelectableLocation` (`422 LOCATION_NOT_SELECTABLE` unless the node is an
active municipality or area) and the row keeps `locationId` plus the location's label in `city`.

- Approving and rejecting each write a platform audit entry. A newly created brand has its selling
  hold refreshed straight away (see `../brand-compliance/README.md`).
