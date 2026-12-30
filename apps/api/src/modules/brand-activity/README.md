# Brand activity

## Purpose

An append-only record of what happens in a brand's dashboard: who changed what, in which role, from which address, and which attempts were refused. The brand owner reads it at `GET /api/brands/me/activity`. Entries exist for the brand owner and any staff member alike, so the owner can see exactly what staff did.

## Structure

- `brand-activity.constants.ts` — page-size bounds, the 730-day retention settings, `BRAND_ACTIVITY_AREAS` (the filter groups, each a list of `BrandActivityAction`s), `BRAND_ACTIVITY_TARGET_TYPE` and `OWNER_ONLY_ATTEMPT`.
- `brand-activity.types.ts` — the shapes of a recorded change (`ActivityChanges`, a map of field to `{ from, to }`), the actor, the list records and filters.
- `brand-activity.utils.ts` — `buildBrandActor(req, res)` (signed-in user id plus `req.ip`), and the pure helpers writers use to build `changes`: `diffTrackedFields`, `toAddedField`, `toRemovedField`, `hasChanges`.
- `brand-activity.repository.ts` — `insert(client, entry)` (takes a transaction client; snapshots the actor's brand role from `brand_memberships`), `insertMany` (the same for one actor's bulk change, resolving the role once), `list` and `listFilterOptions` (read through `prismaRead`, actor names joined in a batch), `deleteExpiredBatch`.
- `brand-activity.recorder.ts` — `recordDeniedAccess`, the best-effort write used when a permission is refused.
- `brand-activity.retention.ts` — `runBrandActivityRetentionSweep`, scheduled daily from `src/jobs/scheduled-jobs.ts`.
- `brand-activity.service.ts`, `brand-activity.controller.ts`, `brand-activity.routes.ts`, `brand-activity.schemas.ts` — the read endpoints.

## Funnel

**User-facing:** the owner opens the activity page and sees entries newest first, such as "Staff member changed the price of a product from 2500 to 3000" or "Staff member was refused: edit products". They can filter by person, by area (products, prices, stock, ...) and by date range, and page back through history.

**Technical:**

- Read: `GET /api/brands/me/activity` → `requireActiveAuth` + `requireRole(BRAND_OWNER)` → controller → `brandActivityService.list` (`requireBrandAccess(actor, ACTIVITY_LOG_VIEW)` resolves the brand, so the query is always scoped to the caller's own brand) → `brandActivityRepository.list` → Postgres. `GET /api/brands/me/activity/filters` returns the people who appear in the log and the area names.
- Write, success: a controller builds the actor with `buildBrandActor(req, res)` and passes it to the service. The service performs the change and calls `brandActivityRepository.insert(tx, ...)` inside the same `prisma.$transaction`, so the change and its entry commit together or not at all.
- Write, refused: `requireBrandAccess` / `requireBrandOwnership` in `src/shared/utils/brand-guard.utils.ts` call `brandActivityRecorder.recordDeniedAccess` when a staff member is refused, then raise the usual 403. `refuseSelfDealing` does the same with the `self_dealing` marker when someone tries to act on their own order, tag or offer through the brand.
- Workspace actor: `buildBrandActor` adds `workspace: { organizationId }` when `resolveBrandWorkspace` marked the request as made inside a brand workspace. The guard uses it to pick the workspace path; `brandActivityRepository.insert` stores the actor as `OWNER` when they own the brand and `STAFF` when they only hold a workspace membership.

## Non-obvious rationale

- **A failed write never leaves an entry, and a failed entry never leaves a write.** The entry is part of the transaction, so if it cannot be written the change is rolled back. This is the opposite of `crm-audit`, which is best-effort. The one exception is the denied entry: there is no change to protect, so a failure to log it is logged and swallowed and the 403 is unchanged.
- **Append-only at the database.** A trigger rejects every `UPDATE` (the only allowed one is the foreign key nulling `actor_user_id` when a user row is deleted, with every other column unchanged) and rejects a `DELETE` unless the row is older than 730 days. Only the retention sweep removes rows, and it deletes in bounded batches using the database clock so it agrees with the trigger.
- **No names or emails are stored.** Entries hold the actor's id and the role they had at that moment. Names are looked up when the page is read, so an account that has been closed or erased shows as "Deactivated account" and the entry itself holds nothing to erase.
- **Changes hold only what changed.** `changes` maps each changed field to its old and new value. Secrets are never recorded: writers pass an explicit list of tracked fields.
- **A price change is its own entry** (`PRODUCT_PRICE_CHANGED`) because it needs a separate permission (`prices:manage`) and owners filter on it. If the same update also changes other fields, a second `PRODUCT_UPDATED` entry carries those.
- **Denied entries carry no IP address.** The permission guard does not see the request; the denial is recorded with the user, the brand and the permission that was refused (`owner_only` for owner-only actions).
- **IP addresses are stored but never shown to the brand.** They exist for Outfiqe's own investigations; returning them would show the owner's and colleagues' addresses to every staff member allowed to read the log.
- **The brand foreign key is `RESTRICT`.** Brands are never deleted in the app; if one ever is, its log must be dealt with deliberately.

## Recording from a new area

Take a `BrandActor` from the controller, resolve the brand with `requireBrandAccess`, and call `brandActivityRepository.insert(tx, { brandId, actor, action, target, changes })` inside the same transaction as the write. Add the action to `BrandActivityAction` in the Prisma schema (with a migration) and to a group in `BRAND_ACTIVITY_AREAS`.

## What is recorded per area

- **Orders** (`ORDER_ADVANCED`, `ORDER_CANCELLATION_REQUESTED`, `ORDER_ITEMS_REPORTED_UNAVAILABLE`, `ORDER_MARKED_READY_FOR_PICKUP`): target is the fulfilment group; status changes carry old and new status, reported items carry order item ids and quantities. No buyer name, phone, address or free-text reason is stored.
- **Returns** (`RETURN_CONFIRMED`): the brand's confirmation of a return. The automatic confirmation after 48 hours has no actor and is not recorded.
- **Pickup locations** (`PICKUP_LOCATION_*`): address fields and contact details of the brand's own pickup place; no coordinates.
- **Tag reviews** (`TAG_APPROVED`, `TAG_REJECTED`): tag id, status change, rejection reason code, whether the muse was trusted.
- **Outfit offers** (`OUTFIT_OFFER_SENT`, `OUTFIT_OFFER_CANCELLED`): build, muse and amount. `OUTFIT_OFFER_ACCEPTED` and `OUTFIT_OFFER_DECLINED` were defined before the real actions were known; those are the muse's actions, so they are never written.
- **Bank accounts** (`BANK_ACCOUNT_ADDED`, `BANK_ACCOUNT_MADE_DEFAULT`): bank name, account name and last four digits only.
- **Withdrawals** (`WITHDRAWAL_REQUESTED`): amount and the last four digits of the payout account.
- **Brand profile** (`BRAND_PROFILE_UPDATED`): the changed profile fields.
- **Staff and roles** (`STAFF_INVITED`, `STAFF_INVITE_REVOKED`, `STAFF_JOINED`, `STAFF_ROLE_CHANGED`, `STAFF_REMOVED`, `STAFF_REACTIVATED`, `ROLE_CREATED`, `ROLE_UPDATED`, `ROLE_DELETED`): written by `crm-access` in the same transaction as the change; targets are `staff_invite`, `staff_member` and `staff_role`. Invited emails are masked, role changes carry the old and new role name, role edits carry the name and sorted permission keys. The actor of a "joined" entry is the joining user, who has no `brand_memberships` row: `insert` snapshots `OWNER` from `brand_memberships` and falls back to `STAFF` for anyone with a membership in the brand's workspace.
- **Workspace** (`WORKSPACE_CREATED`): the owner setting up the brand's CRM workspace; the target is the workspace (`workspace`) and there are no field changes.
- **Not recorded because the brand side has no such write:** order data exports (there is no brand-side export endpoint) and brand payouts (the brand only reads its payout ledger).

## Follow-ups

- Staff and role management have their actions defined but are not recorded yet, and the brand verification and document uploads (`brand-compliance`) are not recorded.
- `DATA_EXPORTED` is defined for a future brand-side export; nothing writes it today.
