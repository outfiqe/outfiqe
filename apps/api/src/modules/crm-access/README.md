# CRM Access

## Purpose

Foundation module for Outfiqe's internal CRM: the tenant/PBAC schema (`Organization`,
`Membership`, `Role`, `Permission`, `RolePermission`, `OrganizationInvite`,
`OwnershipTransferRequest`) and the access layer that grants existing `apps/admin` staff accounts
CRM permissions — no second login, no public signup. Tenant resolution is genuinely
multi-tenant-capable — every request is resolved to an organization by subdomain (with a
single-org fallback), not by grabbing whichever row exists first. Nothing here is built to sell
the product externally (no public signup, no per-org frontend) — the resolution mechanism is just
built correctly from day one so a second organization doesn't require a rearchitecture. This
module owns the tenant/PBAC schema, access on the existing admin auth, custom-role CRUD, and
ownership transfer. The rest of the CRM (billing, Partners/Customers, pipeline & deals,
activities/tasks, support/ticketing, reporting, audit log) lives in the sibling `crm-*` modules;
`docs/PRD-CRM.md` is the product-level reference across all of them.

## Structure

- `crm-access.errors.ts` — `crmAccessErrors`, the errors this module raises from more than one place.
- `crm-access.staff-alerts.ts` — after `updateMembership` commits in a brand workspace, publishes one
  `BRAND_STAFF_ACCESS_CHANGED` event per role change, deactivation and reactivation so the owner is
  notified (a join is announced by `CRM_MEMBER_JOINED`). Fail-open like every event publish.
- `crm-access.types.ts` — record/summary/input types for every entity this module owns.
- `crm-access.constants.ts` — `PERMISSION_CATALOG` (the full permission key catalog, grouped),
  `SELECTABLE_ROLE_PERMISSION_KEYS` (the catalog minus `platform:access` and
  `org:transfer_ownership` — the set a custom role is allowed to grant), and
  `BUILT_IN_ROLE_PERMISSIONS` (the Admin/Member built-in role presets derived from it).
  `TICKET_ASSIGNMENT_PERMISSION_KEYS`, `MEMBER_MANAGEMENT_PERMISSION_KEYS` and
  `BILLING_MANAGEMENT_PERMISSION_KEYS` name the tenant permissions the notification rules use.
- `crm-access.repository.ts` — `crmAccessRepository`: membership reads and writes and the access
  checks, plus every topic repository spread in. Every query is scoped by `organizationId` where
  applicable. `crmInviteService.attachMembershipForInvite` runs `invites/invite.repository.ts`'s
  `acceptInviteWithClient` (the Membership-create + invite-accept pair) inside a transaction, as does `ownership-transfer/ownership-transfer.repository.ts`'s
  `acceptOwnershipTransfer` (moves `Organization.superAdminMembershipId` + marks the request
  accepted).
- `crm-access.query-helpers.ts` — `roleWithPermissionsInclude`/`toRoleWithPermissions`, shared by
  role and membership reads.
- `crm-access.guards.ts` — `assertPermissionKeysWithinActorGrant`, the "you can't grant more than
  you hold" check used by role, membership and invite writes.
- `organizations/` — `organization.service.ts` (create, suggest-from-brand with a unique subdomain,
  list, rename) and `organization.repository.ts`.
- `organizations/organization-trial.*` — the free trial an admin gives a brand workspace:
  `organization-trial.service.ts` (grant, end early, and trim a workspace back to the free tier,
  plus the owner emails), `organization-trial.repository.ts` (the conditional updates and the seat
  trim transaction), `organization-trial.jobs.ts` (`runCrmTrialExpirySweep`) and
  `organization-trial.errors.ts`.
- `organizations/organization-handoff.*` — sending a workspace that is still headed by Outfiqe
  staff to its brand's owner: `organization-handoff.service.ts` (`sendWorkspaceToBrandOwner`) and
  `organization-handoff.repository.ts` (the Admin role lookup, and one transaction that activates
  the owner's Admin membership and revokes live transfer requests).
- `roles/` — `role.service.ts` (custom roles: create/update/delete and the permission catalog) and
  `role.repository.ts`. `GET /crm/permissions` lists only `SELECTABLE_ROLE_PERMISSION_KEYS`, filtered
  in the query: the `permissions` table also holds the platform catalog (`seed-crm.ts` writes both),
  and a brand's role builder must never offer a permission `assertPermissionKeysSelectable` would
  then refuse on save.
- `invites/` — `invite.service.ts` (invite, revoke, accept, and the registration-page lookup used by
  `../auth`) and `invite.repository.ts`. `invite.errors.ts` holds the errors for sending an invite.
- `ownership-transfer/` — `ownership-transfer.service.ts` (create/accept/decline/revoke one pending
  transfer at a time) and `ownership-transfer.repository.ts`.
- `crm-access.utils.ts` — pure mappers: `toMembershipSummary`, `toInviteSummary` (derives
  PENDING/ACCEPTED/REVOKED/EXPIRED from an invite's timestamps, the same shape as
  `admin-invites/admin-invite.utils.ts`'s `toSummary`), `toOrganizationWithViewerContext` (adds the
  calling membership's own `viewerIsSuperAdmin`/`viewerRoleName`/`viewerPermissionKeys` plus any
  `pendingOwnershipTransfer` onto the organization response, so `apps/admin` can decide what to
  render — and what to label the account as in the sidebar — without guessing at a 403),
  `toPendingOwnershipTransferSummary`,
  `extractSubdomain(host, baseDomain)` (a re-export of `@outfiqe/utils`' `extractTenantSubdomain`,
  which `apps/web` and `apps/admin` also use to gate the storefront ⇄ CRM links; `SUBDOMAIN_REGEX`
  and `RESERVED_SUBDOMAINS` likewise re-export the `@outfiqe/utils` originals so all three apps share
  one definition of a valid tenant subdomain — unit-tested via `extractSubdomain` in
  `crm-access.utils.test.ts`), and `buildOrganizationAdminUrl` (see "Non-obvious rationale" for why
  invite/ownership-transfer emails need it instead of the raw `env.ADMIN_URL`).
- `crm-access.service.ts` — `crmAccessService`, the only object other modules import: platform/CRM
  access resolution and membership updates here, with the four topic services spread in. Business
  rules across the module: one pending invite per email, a seat-limit check
  against the org's `crm-billing` subscription (see Non-obvious rationale), accept requires the
  invite's email to match the accepting account and the account to already be a staff account
  (`INVITE_NEEDS_STAFF_ACCOUNT`) — or, for a brand workspace, a shopper account
  (`INVITE_NEEDS_SHOPPER_ACCOUNT`), the SUPERADMIN membership can't be edited via
  `updateMembership` (use ownership transfer instead — see Non-obvious rationale), a member can't
  edit their **own** membership via `updateMembership` (`MEMBERSHIP_SELF_UPDATE_FORBIDDEN` — the
  acting membership id comes from `res.locals.crmMembership` via the controller; stops an admin
  demoting or deactivating themselves into a lockout), one pending ownership-transfer request per
  organization at a time. Custom-role rules live here too — `createRole`/`updateRole`/`deleteRole`/
  `updateOrganization` (see the custom-role-builder bullet in Non-obvious rationale).
- `crm-access.middleware.ts` — `resolveTenant` (resolves the request's `Organization` by
  subdomain, stores it on `res.locals.crmOrganization`), `requirePermission(key)` (reads that
  resolved organization, stacked after `requireAuth` exactly like `#middlewares/require-role.js`),
  and `requirePlatformAccess` (the replacement for a flat `requireRole(UserRole.ADMIN)` on every
  non-CRM `apps/admin` route — see Non-obvious rationale). All three live here, not in
  `#middlewares/`, because they query this module's own repository/service — a shared middleware
  depending on a module would invert this codebase's module → shared dependency direction.
- `crm-access.controller.ts` / `crm-access.routes.ts` — routes mounted at `/api/crm` in `app.ts`.
  `GET /organization` carries `isAwaitingBrandOwner` (brand-linked and still headed by a platform
  ADMIN account, via `isAwaitingBrandOwner` in utils) so brand pages can say the owner hasn't taken
  over yet, and also `activeImpersonation: { byName, since, targetUserName } | null`
  (from `platform-impersonation`'s `findActiveForOrganization`) and `viewerIsImpersonating`
  (`getAuthPrincipal(res)?.impersonation !== undefined` — is the _current_ request itself riding
  an impersonation token, as opposed to an ordinary tenant member merely seeing that one is
  active). Two impersonation-visibility sub-routes live here because they're tenant-scoped:
  `GET /organization/impersonation-log` (`audit:read`, delegates to
  `platformImpersonationService.tenantLog`) and `POST /organization/end-impersonation`
  (`org:update`, delegates to `platformImpersonationService.endAllForOrganization`) — the
  tenant's own kill switch for a support session touching its data.
  `GET /my-workspaces` sits above `resolveTenant` on purpose: it needs only a signed-in user, answers from
  any host, and lists the caller's own ACTIVE workspaces (id, name, subdomain, `isBrandWorkspace`; the
  platform organization excluded, capped at `MAX_MY_WORKSPACES`) so `apps/admin`'s workspace switcher
  can link to the other tenant hosts.
- `crm-access.schemas.ts` — Zod request validation.
- `crm-access.integration.test.ts` — end-to-end through `testApp` + a real test database for membership updates, tenant resolution, platform access and the permission-escalation guards; each topic folder holds its own `*.integration.test.ts`, sharing setup through `src/testing/integration/crm-access-fixtures.ts`.

`apps/api/prisma/seed-crm.ts` seeds the permission catalog, the single Organization, the built-in
roles, the `platform:access` grant on the built-in Admin role, the first SUPERADMIN membership (on
the oldest `UserRole.ADMIN` account), and a platform-org Membership for every other
membership-less `UserRole.ADMIN` account. Those platform-level steps are grouped into
`seedPlatformCrm`, which two entry points share: `seedCrmAccess` (invoked from `prisma/seed.ts`'s
`main()`) runs `seedPlatformCrm` plus the local demo accounts (two Outfiqe admins, two brand
workspaces with an owner and shopper-account staff, a shopper with no workspace; listed in
`docs/TESTING-CRM.md`) and Meridian's paid subscription. Each demo workspace is created through
`crmOrganizationRepository.createOrganizationWithClient`, the same path a brand owner's one-click
setup uses, so demo data has the real shape: the brand owner heads it and staff keep `CUSTOMER`
accounts;
`apps/api/prisma/bootstrap-platform-crm.ts` (`pnpm --filter @outfiqe/api db:bootstrap:crm`) runs
`seedPlatformCrm` alone — no demo data — for provisioning a real deployment whose admin account
was created (via `prisma/createAdmin.ts` or otherwise) after, or instead of, the full seed. The
prod deploy workflow (`.github/workflows/deploy.yml`) runs it on the droplet right after
`prisma migrate deploy`, so a deployment self-heals without a manual step. Everything here is
idempotent — safe to re-run.

## Funnel

**User-facing:** a staff member with `members:invite` sends a CRM invite to an email, picking a
role. If that email already has an Outfiqe staff account, they accept the invite from their own
already-logged-in admin session (`/crm/invites/accept`) — accepting is what grants them CRM access,
and nothing about their `apps/admin` login changes. If the email has no Outfiqe account, the invite
email instead links to a public `/crm/invites/register` page where they set a name and password;
submitting it creates the account and the tenant `Membership` together and signs them in — see the
"Invitees without an Outfiqe account" bullet under Non-obvious rationale.

**Technical:** `crm-access.routes.ts` → `resolveTenant` (resolves `Organization` by subdomain,
falls back to the single seeded org) → `requireAuth` (existing JWT session) → `requirePermission`
(resolves `Membership → Role → RolePermission` for that organization, SUPERADMIN short-circuits)
→ `crm-access.controller.ts` (reads the already-resolved organization via `getResolvedOrganization`
— no repeat query) → `crm-access.service.ts` → `crm-access.repository.ts` → Postgres.

## Non-obvious rationale

- **`Organization` carries denormalised CRM counters** (`contactCount`, `dealCount`,
  `ticketCount`, `activityCount`, `lastCrmActivityAt`). They exist so the platform metrics
  dashboard is a per-org point read instead of a cross-tenant `GROUP BY` over every CRM table.
  They are maintained inline by the `crm-*` write services and reconciled nightly; the true
  values can always be recomputed from the tenant's own rows by
  `prisma/backfill-crm-counters.ts` (`pnpm --filter @outfiqe/api db:backfill:crm-counters`),
  which is what the reconcile job runs.
- **Sending an invite is serialized per organization with a Postgres advisory lock, not a bare
  check-then-write.** `inviteMember` needs three reads to agree with each other — no existing
  membership, no already-pending invite for that email, and the org hasn't used every seat its
  `crm-billing` subscription paid for — and none of those three can be expressed as a single DB
  constraint (the pending-invite check is time-bounded by `expiresAt`, which a partial unique index
  can't encode, unlike the partial-unique pattern this codebase otherwise reaches for first — see
  `crm-billing`, `withdraw-policies`, `coupon-redemptions`). Two concurrent invites for the same
  email, or two concurrent invites that would each individually fit under the seat limit but not
  together, would otherwise both read "safe" and both write. `crmAccessRepository
.acquireOrganizationInviteLock` runs `pg_advisory_xact_lock(hashtext(organizationId))` as the
  first statement inside the same `prisma.$transaction` that then does the checks and the
  `organizationInvite.create` — the lock is released automatically when the transaction commits or
  rolls back, and a second concurrent request for the same organization simply waits for the first
  to finish rather than racing it. Seats in use counts active memberships plus other still-pending
  invites, so reserving a seat by inviting doesn't let a second invite double-book it before the
  first is even accepted. Reactivating a deactivated membership takes the same lock and seat check
  (`crmInviteService.writeWithinSeatLimit`), so removing someone and bringing them back can't
  exceed the limit either. An organization with no `Subscription` row yet (still on its trial) has
  no seat limit to check — `crm-billing`'s own trial/advanced-feature gate is what limits a trial,
  not this. **The exception is a brand workspace** (`linkedBrandId` set): outside a paid
  period it is limited to the owner plus `BRAND_WORKSPACE_FREE_STAFF_SEATS` (1) staff seat, and
  within one its subscription's `seats` applies. A started but unpaid checkout grants no seats. `resolveSeatLimit` in
  `crm-access.utils.ts` is the one rule both `assertSeatAvailable` and
  `crmInviteService.getSeatUsage` (used, limit) read; `null` means unlimited.
- **Free trials are given by a platform admin, never claimed by the brand.** Outfiqe onboards brands
  personally and picks who gets premium features, so there is no brand-facing "start trial" route.
  `POST /crm/organizations/:organizationId/trial` (`days` 1–365, `staffSeats` 1–50, default 1, bounds
  in `WORKSPACE_TRIAL_LIMITS` from `@outfiqe/utils` so the admin form shares them) and
  `DELETE /crm/organizations/:organizationId/trial` both need `platform:organizations:manage`, are
  rate limited per admin, and are recorded in the platform audit log (`workspace-trial.granted` /
  `.ended`, old and new values in the metadata). They are not written to the brand activity log,
  whose insert requires the actor to hold a brand membership and an Outfiqe admin does not.
  Only brand workspaces (`linkedBrandId` set, not the platform organization) can be given a trial.
- **A brand's workspace is always created for the brand's owner.** `createOrganization` refuses a
  `linkedBrandId` without a `targetOwnerUserId` (`createOrganizationSchema` rejects it with a 422,
  the service re-checks and answers `BRAND_OWNER_REQUIRED`, or `BRAND_HAS_NO_OWNER` when the brand
  has no owner account) and always checks the target is that brand's owner, so an Outfiqe admin can
  no longer end up as the permanent head of a brand's workspace by creating it for themselves.
- **Stuck hand-offs are visible and resendable.** `GET /crm/organizations` takes an optional `q` (name or subdomain). Every item carries
  `ownerHandoff`: `null` unless the workspace is brand-linked and its head membership belongs to an
  `ADMIN` account; otherwise `NO_OWNER_INVITED` (no transfer request ever), `AWAITING_OWNER` (the
  latest request is live; carries `expiresAt` and the recipient's name) or `HANDOFF_EXPIRED` (the
  latest request expired, was declined or was revoked). `deriveOwnerHandoff` in `crm-access.utils.ts`
  is the one rule; the repository reads only each workspace's latest request in the list query
  (indexed on `organization_id`), so there are no per-row queries. Only the latest request matters
  because a new one can't be created while another is live. The status values live in
  `OWNER_HANDOFF_STATUS` in `@outfiqe/utils` so `apps/admin` shares them.
  `POST /crm/organizations/:organizationId/owner-handoff` (`platform:organizations:manage`, rate
  limited, audited as `workspace-owner-handoff.sent`) resends it: 409 `OWNER_HANDOFF_NOT_NEEDED` when
  the workspace isn't in that state, 409 `BRAND_HAS_NO_OWNER` when the brand has no owner. It
  activates (or creates, or reactivates) the owner's Admin membership and revokes any live request in
  one transaction, then calls `createOwnershipTransfer` (which emails the owner). Those two steps are
  not one transaction because the transfer service reads through its own client; if the second fails
  the workspace is left with no live request, which shows as `HANDOFF_EXPIRED` and can simply be
  resent.
- **One trial per workspace, enforced by a conditional update rather than a read then a write.**
  The grant is `updateMany where trialEndsAt IS NULL AND no subscription`, so two admins clicking at
  once cannot both win: one gets 200, the other a 409 (`TRIAL_ALREADY_GIVEN`, or
  `WORKSPACE_HAS_SUBSCRIPTION`). `trialEndsAt` being set at all, even in the past, counts as having
  had a trial, which is why an admin-created organization (it gets the automatic 60-day trial at
  creation) cannot be given a second one. A subscription created in the instant between the update
  and a concurrent checkout is not guarded: `resolveSeatLimit` already prefers a paid subscription, so
  the only effect is a trial row that never matters.
- **Seat limit during a trial.** `resolveSeatLimit` gives a brand workspace on a running trial the
  owner plus `trialStaffSeats`; a paid subscription still wins, and a trial whose `trialStaffSeats` is
  null (the automatic trial) keeps the free staff seat. Ending the trial early sets `trialEndsAt` to
  now, so the limit drops immediately.
- **When a trial ends the workspace returns to the free tier without deleting anyone.** Both end
  paths (the admin ending it early, and `runCrmTrialExpirySweep` hourly, 50 workspaces per run) call
  `trimToFreeTierSeats`: under the same advisory lock the invite and reactivation paths use, it sets
  the most recently joined active non-owner memberships beyond the free staff seat to `DEACTIVATED`,
  revokes the newest pending invites that no longer fit, and stamps `trialSeatsTrimmedAt`. That stamp
  is what makes the sweep idempotent (a second run finds nothing); the sweep only considers
  workspaces whose trial granted more than the free seat and that have never paid for a subscription. Paused members get
  `CRM_MEMBERSHIP_ENDED` like any removed member, and the brand owner gets one email naming who was
  paused. The owner can reactivate anyone later, which goes through the normal seat check. Granting
  a trial clears the stamp. No email goes out when a trial ends early or expires with nobody paused.
  Emails go to the brand's owner account (not the organization's SUPERADMIN, who is the onboarding
  admin until the ownership hand-off is accepted) and a failed send is logged, never thrown.
- **`createOrganizationWithClient` lets another module create an organization inside its own
  transaction** (`createOrganization` is the same code wrapped in `prisma.$transaction`, the
  pattern `acceptInvite`/`acceptInviteWithClient` already use). `startsTrial: false` leaves
  `trialEndsAt` null, so the advanced features stay locked until a plan is bought. Brand owners get
  their workspace this way from `POST /brands/me/workspace` (see `../brands/README.md`) — the owner
  becomes the creating membership with the Admin role, so there is no hand-off.
- **A failed invite email no longer leaves a phantom "pending" invite behind.** The invite row and
  the email used to happen back to back with nothing catching a `sendEmail` failure; if the email
  provider hiccuped, the caller got a 500 for what looked like a failed invite, but the invite row
  had already committed — the next attempt would 409 with `INVITE_ALREADY_PENDING` for an invite
  the sender never saw succeed. The DB write now happens first and is the only thing that can fail
  the request; `sendEmail` is wrapped in its own try/catch that logs and swallows, the same
  fire-and-forget treatment `platform-impersonation`'s session-started email already gets, since an
  invite that exists but didn't get emailed is a recoverable ops issue (resend, or the invitee finds
  the tenant's own `Pending invites` list), while a phantom invite blocking every future one is not.
- **SUPERADMIN is not a `Role` row.** It's `Organization.superAdminMembershipId`, a direct FK to
  one `Membership` — so it can't be edited down, duplicated, or granted through the invite flow
  (`OrganizationInvite.roleId` only ever points at a real `Role`). It's set once by the seed
  script or by `createOrganization`, and moved only through the ownership-transfer flow below.
- **Tenant resolution is subdomain-first, platform-org-fallback, resolved once per request.**
  `resolveTenant` extracts a subdomain from `resolveTenantHostname` (which prefers `X-Forwarded-Host`
  over `req.hostname` when present — see the bullet below) against `env.TENANT_BASE_DOMAIN`
  (`extractSubdomain` — rejects malformed labels and a reserved list: `www`, `api`, `admin`, `app`,
  `crm`, etc.). If a subdomain is present, the organization **must** match it exactly — an unknown
  subdomain is a `404`, never a silent fallback, since that would let a mistyped/malicious subdomain
  reach the wrong tenant's data. Only the _absence_ of a subdomain (today's only real traffic —
  `apps/admin` calls a single fixed API host, whether that's a platform staff member's own login or
  a tenant staff member browsing without ever hitting their org's subdomain) falls back to
  `findPlatformOrganization()` — this **is** meant to resolve to the platform organization, not away
  from it. Outfiqe's own staff dogfood the CRM against their own platform `Organization` row (its own
  contacts/deals/tickets), and `AdminSidebar`'s `shouldShowCrmSection`/`shouldShowPlatformSection`
  (`apps/admin/src/components/AdminSidebar.utils.ts`) depend on this resolving to the platform org
  specifically to hide the redundant "CRM" nav section for platform staff. An earlier pass scoped
  this fallback to `TENANT_ORGANIZATION_SCOPE` instead, meaning to stop a no-subdomain request from
  resolving to the platform org — but that was the one caller where resolving to the platform org was
  correct; scoping it away instead made every subdomain-less request resolve to an arbitrary real
  tenant (`ORDER BY createdAt ASC`, i.e. whichever tenant happened to be oldest), which is both a
  cross-tenant correctness bug and the cause of platform staff seeing a broken, duplicated
  CRM-plus-Platform sidebar after a failed/403'd organization lookup. `findDefaultOrganization` was
  removed entirely rather than re-scoped, since it's now identical to `findPlatformOrganization`
  and keeping both invited the same mistake again. `TENANT_ORGANIZATION_SCOPE` is still correct and
  still used elsewhere (`listOrganizations`, `platform-metrics`) — those callers genuinely want "every
  real tenant, never the platform org itself," which is a different question than "who does a
  subdomain-less request belong to." The result is stored once on `res.locals.crmOrganization`
  (`getResolvedOrganization`), so `requirePermission` and every controller method read it instead
  of re-querying — the same "resolve once, read from `res.locals`" shape `requireAuth`/
  `res.locals.auth` already uses.
- **`apps/admin` calls the API same-origin (`apiClient`'s baseURL defaults to `/api`, not a fixed
  cross-origin host), so a request's `Host` header is genuinely whatever the browser navigated
  to.** That's what lets `resolveTenant` see a real org subdomain from actual browser traffic, not
  just curl/tests — the request reaches the API through whichever proxy is in front of the app
  (`apps/web`'s `next.config.ts` rewrites in the normal dev/deploy setup, `apps/admin`'s own
  `vite.config.ts` dev proxy when run standalone). `env.ADMIN_URL` (used to build the invite email
  link) follows the same rule: it has to be the proxied, browser-facing origin, not a raw
  backing-server port, or the person clicking the link lands on a different origin than the one
  they're already logged into.
- **`resolveTenantHostname` reads `X-Forwarded-Host` ahead of `req.hostname`, because production is
  a two-hop proxy chain, not one.** `apps/web`'s rewrite (`next.config.ts`) forwards `/api/*` to an
  absolute external `apiUrl`, and that outgoing request's literal `Host` becomes the API's own
  domain (`api.outfiqe.com`) — a **reserved** subdomain — not the tenant subdomain the browser is
  actually on. `app.set("trust proxy", 1)` only trusts the immediate connecting peer for
  `req.hostname`, which isn't enough on its own to guarantee the original browser-facing host
  survives two hops — so `resolveTenant` reads `X-Forwarded-Host` itself instead of depending on
  that. This was a real, live bug caught in production: every tenant organization created after the
  wildcard subdomain went live hit "no CRM access" for its actual, correctly-provisioned owner,
  because tenant resolution silently fell back to the default organization every single time. Falls
  back to `req.hostname` when `X-Forwarded-Host` is absent (local dev, `.env.test`, any single-hop
  setup), so nothing here changes outside the two-hop case. **This app-side fix alone did not fix
  the bug** — Caddy (`deploy/Caddyfile`), the second hop, does not pass an incoming
  `X-Forwarded-Host` through by default; it needs an explicit `header_up` line, or it overwrites the
  header with its own `Host` before the API ever sees it. See `deploy/README.md`'s "Known gotchas"
  for that half of the fix, and why a Caddyfile change needs an explicit reload on deploy, not just
  a file sync, to actually take effect.
  **Trusting a forwarded host for routing doesn't weaken authorization** — `requirePermission`
  independently re-checks `findMembershipByUserAndOrg` against whatever organization actually
  resolves, so a forged header can only make a request resolve to the _wrong_ org (still a `403`),
  never grant access to an org the caller has no real membership in — proven directly in
  `crm-access.integration.test.ts`'s "never grants cross-tenant access from a forged X-Forwarded-Host
  header".
- **`buildOrganizationAdminUrl` strips a trailing slash off the admin url/pathname before appending
  `path`**, rather than trusting `env.ADMIN_URL` to always be trailing-slash-free and always carry a
  path. Every local `.env` and `.env.test` sets `ADMIN_URL` with a path (`http://localhost:3000/admin`),
  so this never surfaced there — but a bare or trailing-slash `ADMIN_URL` (`https://outfiqe.com`
  instead of `https://outfiqe.com/admin`) silently produced a doubled-slash, wrong-path invite link
  (`daraz.outfiqe.com//crm` instead of `daraz.outfiqe.com/admin/crm`) that a user actually hit in
  production — caught from a real invite email, not a hypothetical.
  **This function has always faithfully reproduced whatever path `env.ADMIN_URL` actually carries —
  it has no way to know the admin SPA's `/admin` basepath is mandatory.** The admin app's own
  `vite.config.ts` (`base: "/admin/"`) and `main.tsx` (`basepath: "/admin"`) hard-require every URL
  that reaches it to include `/admin`, on any hostname. A bare `ADMIN_URL` (no path at all, e.g.
  `https://outfiqe.com`) produces a link that is missing `/admin` entirely
  (`daraz.outfiqe.com/crm`) rather than doubled — same root cause as the bug above, just without a
  trailing slash to trigger it. `deploy/.env.prod.example` and `deploy/.env.dev.example` previously
  set exactly this bare form; they're fixed to include `/admin` now, but an already-deployed
  `.env.prod`/`.env.dev` on the server needs the same fix applied and the `api`/`worker` containers
  recreated for it to take effect — see `deploy/README.md`'s "Known gotchas".
- **Creating a second organization** (`POST /api/crm/organizations`) is deliberately not
  tenant-scoped — there's no `Membership` to check permissions against before the org exists — so
  it's gated on `requirePlatformRole("platform:organizations:manage")` instead (see
  `platform-access/README.md`), registered before `crmAccessRoutes.use(resolveTenant, ...)` so it
  never runs through tenant resolution at all. `GET /organizations`/`/organizations/suggest` stay
  on the coarser `requirePlatformAccess` view gate — tenant creation is the sensitive action here,
  not looking at the list. The
  creating account automatically becomes the new org's SUPERADMIN at creation time — matching how
  creating a workspace in Slack/Notion/Vercel makes you its owner, not a separate "assign yourself"
  step — but see the next bullet for what happens immediately after, when a target owner is given.
- **`createOrganization`'s optional `targetOwnerUserId` hands the new org off to a real business
  automatically, reusing ownership transfer rather than a second acceptance mechanism.** When
  provided (from `apps/admin`'s Organizations screen, which resolves it from an existing `Brand`'s
  owner via `suggestOrganizationFromBrand`), the creating staff member still becomes SUPERADMIN
  first as above, but the service then creates a Membership for the target in the org's built-in
  Admin role and immediately calls `createOwnershipTransfer` from the creator to that new
  membership with `removeSenderMembershipOnAccept: true` — the exact same accept/decline flow (and
  UI, and email) a manual "Transfer ownership" click already produces. The target only becomes
  SUPERADMIN once they accept, and the creating staff member is removed from the organization
  entirely at that point, since a platform staffer concierge-provisioning an org for an external
  business has no legitimate reason to remain a member afterward — unlike the manual transfer flow,
  where that's a real per-transfer choice (see the ownership-transfer bullet below), it's hardcoded
  here.
  Before anything is created the target is loaded and must be a brand owner, platform admin or
  tenant staff account; a shopper, rider or missing account is refused with
  `TARGET_OWNER_NOT_ELIGIBLE` (422) so a refused hand-off leaves no organization behind. The
  database trigger on `memberships` is the backstop if the account's role changes in between.
- **`Organization.linkedBrandId` is the anchor every tenant-scoped commerce query hangs off.**
  Nullable (the platform org and any org not yet tied to a commerce brand have none), `@unique`
  (one `Brand` backs at most one tenant `Organization`), `onDelete: SetNull` (deleting a brand
  doesn't cascade-delete a whole CRM tenant). It's set at provisioning time — the Organizations
  screen already makes the staffer pick a `Brand`, so `POST /api/crm/organizations` now persists
  that choice onto the created row via `createOrganization`'s `linkedBrandId`. A second org for a
  brand that already backs one is rejected as `BRAND_ALREADY_LINKED` (409) off the DB `@unique`
  itself — not a read-then-write pre-check — with the raw Prisma error kept server-side only;
  `uniqueConstraintTargetIncludes` (`shared/utils/prisma.utils.ts`) is what tells that violation
  apart from a `subdomain` collision, since Prisma 7's driver-adapter errors carry the offending
  columns under `meta.driverAdapterError.cause.constraint.fields`, not the legacy `meta.target`.
  `suggestOrganizationFromBrand` additionally returns `existingOrganizationForBrand` so the
  platform admin sees an already-onboarded brand before submitting — surfaced, not silently
  blocked, the same treatment `ownerExistingOrganizations` already gets.
- **`suggestOrganizationFromBrand` derives a subdomain suggestion, never a silent commitment.**
  `Brand` has no slug field, so the suggestion slugifies the brand's name and retries with a random
  suffix on collision — the same `slugifyHandle`/`withHandleSuffix` pair `user.repository.ts`
  already uses for `User.handle` collisions, reused rather than reinventing a second collision
  strategy. It also surfaces every organization the resolved owner already has
  (`findOrganizationsOwnedByUser`) so the platform admin can see, not just guess, whether they're
  about to onboard the same business a second time — allowed, since a real company can legitimately
  run more than one business, but never silent.
- **Tenant organizations must never reach Outfiqe's own commerce-admin sections** (Products,
  Orders, Brand applications, Commissions, Withdrawals, etc.). Once real tenant orgs exist with
  their own `UserRole.TENANT_STAFF` staff (e.g. a Meridian Apparel employee), gating every non-CRM
  `apps/admin` route on a flat `requireRole(UserRole.ADMIN)` — the same check CRM membership
  eligibility uses — would let that staff member see Outfiqe's own data. `requirePlatformAccess`
  fixes this as PBAC, not a hardcoded organization-id check: `Organization.isPlatformOrg` marks
  exactly one row (Outfiqe's own, set in `seed-crm.ts`) as the platform organization, and a new
  `platform:access` permission (its own catalog group, `"Platform"`) is deliberately **excluded**
  from `BUILT_IN_ROLE_PERMISSIONS` so no tenant org's Admin/Member role ever receives it
  automatically — it's granted only to Outfiqe's own built-in Admin role via a dedicated seed step,
  the same "special, not automatic" treatment `org:transfer_ownership` already gets.
  `requirePlatformAccess` resolves in order: not `UserRole.ADMIN` → `403`; an active `Membership`
  in the platform org that's either its SUPERADMIN, a co-founder (`isPlatformSuperAdmin`, whatever role they hold), or whose role holds any `platform:*` permission (or the legacy `platform:access` key) → **allow**; any
  other combination (including zero memberships anywhere, or a `Membership` only in a tenant org)
  → **deny**. Passing this gate only means "platform staff" — every platform route then checks
  its own permission (see `platform-access/README.md`). `platformAccessService.resolveAccess`
  holds this resolution once, and `crm-access.service.ts`'s `resolveHasPlatformAccess` delegates to it,
  reused by both the middleware and `auth.service.ts`'s `getCurrentUser` (which exposes it to
  `apps/admin` as `hasPlatformAccess` on `/api/auth/me`, so `AdminSidebar` can hide non-CRM
  navigation for tenant-only staff).
- **Zero memberships anywhere denies platform access — it used to grandfather every such account
  as an implicit `allow`.** That grandfather clause was meant to cover admin accounts that predate
  the CRM system entirely, but it couldn't tell that apart from a brand-new tenant staff member who
  simply hadn't accepted a CRM invite yet — meaning any freshly-created `UserRole.ADMIN` account
  had full access to Outfiqe's real internal data (Products, Orders, Brand applications, etc.)
  until the moment they accepted an invite, if they ever did. Fixed as a deny-by-default default
  instead, with two companion changes so it doesn't regress real onboarding: `seed-crm.ts`'s
  `seedPlatformStaffMemberships` backfills every pre-existing zero-membership `UserRole.ADMIN`
  account with a real platform-org Membership (one-time, idempotent; demo brand staff are `CUSTOMER` accounts, so it never sweeps them in); and `auth.service.ts`'s `registerAdmin` (the ongoing path that
  creates brand-new platform staff accounts via the admin-invite flow) now grants a platform-org
  Membership atomically in the same transaction as the user create and invite-accept, via
  `crmAccessService.grantPlatformStaffMembership`, so every future legitimate hire is explicitly
  provisioned instead of implicitly trusted. `grantPlatformStaffMembership` now takes an explicit
  `roleId` (the invite's chosen role, see `admin-invites` and `platform-roles`) instead of
  hardcoding the built-in "Admin" role, and `seedPlatformStaffMemberships`'s own fallback (for
  accounts that reach the platform org outside the invite flow entirely) now defaults to the
  zero-access "Member" role rather than "Admin" — secure-by-default, not a demotion of anyone
  already provisioned.
- **`MembershipRecord` carries `isPlatformSuperAdmin`.** `platform-access.service.ts`'s
  `permissionKeysFor` treats a co-founder (`Membership.isPlatformSuperAdmin`) the same as the
  platform org's single `Organization.superAdminMembershipId` — both get every
  `PLATFORM_PERMISSION_CATALOG` key regardless of their assigned role. Without this, a co-founder
  freshly bootstrapped onto the now-zero-access "Member" role (see above) would have no real
  platform access despite being flagged a co-founder.
- **Inviting an existing staff account (`UserRole.ADMIN` or `UserRole.TENANT_STAFF`)** takes the logged-in accept path: `acceptInvite`
  checks the accepting account's email matches the invite's email, so a valid token can't be
  redeemed by a different logged-in staff member than the one it was addressed to, and refuses any
  non-staff account (a shopper, creator or brand owner whose email happens to match) with
  `403 INVITE_NEEDS_STAFF_ACCOUNT` so a CRM membership never lands on a second kind of account. An email that
  already belongs to a **non-staff** account (a storefront shopper/creator) is rejected outright
  (`409 EMAIL_IN_USE`) rather than silently privilege-escalated — linking a consumer login to a
  tenant is a deliberate future step, not an emailed-link side effect.
- **Invitees without an Outfiqe account register on accept, and get a tenant membership only.**
  `inviteMember` no longer requires the target to pre-exist — when `userRepository.findByEmail`
  finds nothing it still creates the `OrganizationInvite` and points the email at
  `/crm/invites/register` instead of `/crm/invites/accept`. That public page calls
  `GET /api/auth/invite/crm` (→ `crmAccessService.getInviteRegistrationInfo`) to show the org/role,
  then `POST /api/auth/register/crm-invite` (→ `auth.service.registerFromCrmInvite`) creates the
  `User` as `UserRole.ADMIN`, `emailVerified: true` (the invite email is proof of control), and the
  tenant `Membership` in one transaction via `crmAccessService.attachMembershipForInvite`, then
  issues the normal session. New tenant staff are `UserRole.ADMIN` with a **tenant-only** membership
  and **no platform-org membership**, so `resolveHasPlatformAccess` stays `false` and they never see
  Outfiqe's own admin — the same "Meridian Apparel employee" shape the platform-access bullet above
  describes. This is deliberately the existing identity model, not a new `UserRole` value; a
  dedicated tenant-staff role is a separate, larger schema decision. The endpoint is IP
  rate-limited (`registerIpRateLimit`) and gated by the single-use opaque invite token, matching
  `register/admin` and `register/brand`; a token whose email has since been claimed returns
  `409 USER_EXISTS`.
- **Custom-role builder: what a tenant can and can't do to its own roles.** `POST/PATCH/DELETE
/api/crm/roles` (gated `roles:manage`) let a tenant compose roles from any subset of
  `SELECTABLE_ROLE_PERMISSION_KEYS`. Four rules are enforced server-side, not just in the admin UI:
  a built-in role (`isBuiltIn`, the seeded Admin/Member) is never editable or deletable
  (`403 ROLE_IS_BUILT_IN`); a role that still has any `Membership` — active or deactivated — can't
  be deleted (`409 ROLE_IN_USE`, pre-checked via `countMembershipsForRole` and again caught off the
  `Membership.role` FK `Restrict` for the concurrent-write race); `platform:access` and
  `org:transfer_ownership` (and any key not in the catalog at all) are rejected on create/update
  (`400 INVALID_PERMISSION_KEYS` via `findUnselectablePermissionKeys`), the same "special, not
  automatic" treatment those two keys already get in `BUILT_IN_ROLE_PERMISSIONS`; a duplicate name
  is a `409 ROLE_NAME_TAKEN` off the `@@unique([organizationId, name])` constraint, not a
  read-then-write pre-check, with the raw Prisma error kept server-side. `updateRole` replaces the
  whole `RolePermission` set in one transaction (delete-all + `createMany`) rather than diffing.
  `PATCH /api/crm/organization` (gated `org:update`) renames the organization — the one org-settings
  write a tenant has. `findOrganizationByLinkedBrandId` and the `linkedBrand` name join on
  `listOrganizations` remain the only Step-0 additions.
- **Granting a permission to someone else requires holding it yourself — a fifth server-side rule
  on the custom-role builder, plus the same rule on membership role changes and invites.**
  `roles:manage`, `members:manage` and `members:invite` are all real, independently grantable
  permissions — a tenant can hand any one of them to a custom role without the other two. Before
  this rule existed, that meant a member with only `members:invite` could invite a brand-new
  account straight into the built-in Admin role (every selectable permission), or a member with
  only `members:manage` could repoint any teammate's role to Admin, with nothing checking the
  _acting_ member's own grant against what they were handing out — a real, unauthenticated-by-role
  privilege-escalation hole, not a hypothetical. `assertPermissionKeysWithinActorGrant`
  (`crm-access.service.ts`) closes it: `createRole`, `updateRole`, `updateMembership` and
  `inviteMember` all take the acting membership's own permission grant
  (`toActingPermissionGrant`, `crm-access.utils.ts` — `{ isSuperAdmin, permissionKeys }` built from
  `res.locals.crmMembership` in the controller) and reject any permission key beyond it with
  `403 PERMISSION_EXCEEDS_ACTOR_GRANT`. The SUPERADMIN always bypasses this check, deliberately —
  ownership can move to a membership holding any role via ownership transfer (see below), so a
  SUPERADMIN's own role permissions are not a reliable ceiling for what they're allowed to grant.
  `updateRole` only checks the permissions being **newly added** (diffed against the role's current
  permission set), not the full submitted set, so a `roles:manage` holder can still freely rename a
  role or strip permissions from it — including ones they don't personally hold — without hitting
  this check; only _adding_ a permission they lack is blocked. The `apps/admin` UI mirrors this as
  defense-in-depth, not as the actual boundary: `RoleFormModal` disables a permission checkbox the
  viewer can't grant (unless it was already on the role being edited), and `MembersSection`/
  `InviteSection` filter their role pickers to roles the viewer could actually assign — but the
  server-side check above is what actually stops it, proven in
  `crm-access.integration.test.ts`'s "Permission escalation guards" tests, which hit the raw API
  directly.
- **`listOrganizations` is scoped `isPlatformOrg: false`** (`TENANT_ORGANIZATION_SCOPE` from
  `#constants/organization.constants`, shared with `platform-metrics`). The platform org is an
  `Organization` row too but not a tenant, so the admin "Organizations" screen — which manages CRM
  tenants — must not list it. `platform-metrics` applies the same constant to every tenant query.
- **`listOrganizations` is cursor-paginated** (`cursor`/`limit`, same `take: limit + 1` /
  `hasMore` shape every other paginated list in this codebase uses), rather than a single unbounded
  `findMany` — every tenant that signs up grows this table without bound. The admin Organizations
  screen uses `useInfiniteQuery` with a "Load more" button, the same pattern `AuditPage` uses.
- **Ownership transfer requires the recipient's acceptance — it's never an immediate, unilateral
  handoff.** Every other membership-changing action in this module already works this way (CRM
  invites, admin invites both require an explicit accept step), so this follows the same shape
  rather than inventing a new one: the SUPERADMIN creates an `OwnershipTransferRequest` targeting
  an existing active `Membership` in the same organization, the target user accepts or declines it
  themselves, and only acceptance actually moves `superAdminMembershipId`. Only one pending request
  per organization at a time (`findPendingOwnershipTransfer`, the same "check for an existing
  pending thing" shape as `findPendingInviteByEmail`). `declinedAt` is a separate column from
  `revokedAt` even though both just mean "no longer actionable," because two different people can
  end a pending request from two different sides (recipient declines vs. sender/SUPERADMIN
  cancels) — worth distinguishing in the data.
- **Whether the sender keeps their own membership after a transfer is an explicit choice made at
  request time, not a system-decided default** (`removeSenderMembershipOnAccept`, set from
  `createOwnershipTransfer`'s `removeSenderMembership` argument, unchecked by default in
  `apps/admin`'s modal). The system can't tell apart a support/concierge account handing an org
  back to its real owner (who should lose access entirely) from a real business owner handing off
  to a co-founder (who should very much stay a member) — both look identical as `Membership A
transfers to Membership B`. Rather than guessing, the person initiating the transfer decides,
  the same way GitHub asks "remain a collaborator?" when transferring a repository. When set,
  `acceptOwnershipTransfer` deletes the `fromMembership` row in the same transaction that moves
  `superAdminMembershipId` — which also cascades away any of that membership's own historical
  `OwnershipTransferRequest` rows via the existing `onDelete: Cascade` on `fromMembershipId`, since
  they're no longer meaningful once the membership itself is gone.
- **Only the current SUPERADMIN can initiate a transfer, and this falls out of the existing
  permission model for free.** `org:transfer_ownership` is deliberately in
  `SUPERADMIN_ONLY_PERMISSION_KEYS` (excluded from every role's default permission set, granted to
  nobody), so `requirePermission("org:transfer_ownership")` only ever passes through the
  SUPERADMIN bypass already built into `requirePermission` — no separate "is this the SUPERADMIN"
  check needed on the route. `crm-access.service.ts`'s `createOwnershipTransfer` still validates
  `organization.superAdminMembershipId === fromMembershipId` directly as defense in depth, the
  same reasoning `updateMembership`'s SUPERADMIN-lock check already uses.
- **This is deliberately still a single-SUPERADMIN model** — `superAdminMembershipId` stays one FK,
  moved by transfer, not a set of equal-rank "Owners." Multiple owners (matching how Slack/GitHub
  reduce the single-point-of-failure risk of one irreplaceable account) is a bigger, separate
  schema decision, not folded into this.
- **`TENANT_BASE_DOMAIN` is `outfiqe.local` in local dev, never bare `localhost`.** The session
  cookie (`shared/utils/cookie.utils.ts`) is set with `domain: env.TENANT_BASE_DOMAIN` so one login
  is shared across every tenant subdomain — the same mechanism a real deployment on `outfiqe.com`
  needs to make `daraz.outfiqe.com` and `meridian.outfiqe.com` share a session without
  re-authenticating. Browsers (and curl) refuse to honor a `Domain=` cookie on a single-label host
  like `localhost` — it has no dots, so it's treated like a public suffix and subdomain
  cookie-sharing is blocked outright (the same supercookie-prevention rule that stops a cookie
  being scoped to bare `com`). A real domain (`outfiqe.com`) is inherently multi-label so it never
  hits this in production; locally it means `localhost` genuinely cannot carry a session across
  subdomains — not just for CRM tenant testing, for every login. See the root `README.md`'s "Local
  domain setup" for the required env values and hosts-file entries.
- **`apps/api/.env.test` pins its own `TENANT_BASE_DOMAIN=localhost`, rather than inheriting
  whatever the developer's own `apps/api/.env` says.** The integration test fixtures use
  `*.localhost` Host headers throughout (`crm-access.integration.test.ts`'s "Tenant resolution via
  subdomain" suite), and the env loader falls back to `.env` for anything `.env.test` doesn't set —
  so once local dev permanently switched to `TENANT_BASE_DOMAIN=outfiqe.local` (see the bullet
  above), those tests silently started resolving the wrong organization. Tests must not depend on
  a developer's personal dev-domain choice; `.env.test`/`.env.test.example` pin it explicitly so
  the suite behaves the same on every machine regardless of local `.env` customization.
- **`acceptInvite`'s transaction retries on a real Postgres deadlock instead of failing the
  request.** `acceptInviteWithClient` inserts a `Membership` row referencing the invite's
  `organizationId`/`roleId`, then updates the `OrganizationInvite` row — two concurrent accepts
  into the _same_ organization (two different invitees, or a retried client request) both take a
  row lock on that shared `Organization`/`Role` parent for the FK check, which Postgres can
  legitimately resolve as a deadlock (`40P01`) rather than blocking forever. Prisma 7's
  driver-adapter path doesn't surface that as the documented `P2034` write-conflict code — it wraps
  it as a generic `P2039` with the raw SQLSTATE inside `meta.driverAdapterError.cause.originalCode`
  — so `isDeadlockError`/`runWithDeadlockRetry` (`shared/utils/prisma.utils.ts`) check that raw code
  directly rather than trusting `P2034` alone. Retrying is the standard, correct response to this
  class of error (the loser transaction did nothing wrong; it just lost a race), not a workaround
  for a bug in this function's own logic. A genuine deadlock means Postgres rolled the aborted
  transaction back in full — nothing it did was committed — so blindly redoing the same insert is
  always safe; there is deliberately no "did I already do this?" check anywhere in `acceptInvite`
  before it inserts. **An earlier version of this function did add such a check** (looking up an
  existing membership before every insert attempt, to make retries idempotent) and it introduced a
  real bug: two truly concurrent accepts of the same invite could both pass that check before
  either had committed, so the loser found the winner's now-committed membership and returned it as
  its own success instead of the conflict it actually was — silently handing out `201` to both
  requests for what should have been `201`/`409`. The insert's own `Membership` unique constraint on
  `(userId, organizationId)` is the only thing that can adjudicate this correctly, because it is
  evaluated inside the database at commit time, not read-then-write in application code — the loser
  always gets a real `P2002`, which `crm-access.service.ts`'s `acceptInvite` already catches and
  turns into `409 MEMBER_EXISTS`. Calling `crmAccessRepository.acceptInviteWithClient` again for an
  invite it has already granted (whether that is a genuine second race entrant or a direct repeat call) is
  expected to throw that same `P2002` rather than quietly succeed a second time — the service layer
  is what owns deciding what a caller-facing retry should see, via its own pre-check
  (`findAcceptableInvite` rejects an already-accepted invite outright) before ever reaching the
  repository.

**Brand workspaces: who is on the team and what they may do.** A workspace with `linkedBrandId` is a
brand's own CRM workspace, and its active `Membership` rows are the brand's staff — the single source
of truth, so `brand_memberships` stays owner-only. A person's account (`User.role`) is separate from
who they work for (the membership) and what they may do there (the membership's role).

- **Who can join.** Migration `20261217150000_allow_shoppers_as_brand_staff` rewrites the membership
  trigger: a platform organization still takes only `ADMIN`, `TENANT_STAFF` and `BRAND_OWNER`
  accounts; a brand workspace takes `CUSTOMER` (staff keep their shopper account and can work for
  several brands), `ADMIN` (onboarding before hand-off) and the brand's own owner (an `OWNER` row in
  `brand_memberships` for that brand). `TENANT_STAFF` and `RIDER` accounts, and another brand's
  owner, are refused. The rows it reads are locked `FOR SHARE`, so a concurrent change can't slip
  past. The existing rule that an account's role can't change while it has any membership still
  covers a shopper who is staff. The trigger only runs on insert or on moving a membership to another
  user, so existing memberships (for example `TENANT_STAFF` members of a brand workspace) are left
  alone; it does not re-check when `linked_brand_id` is set later.
- **Invites.** `canAccountRoleJoinByInvite` decides per workspace type: platform workspaces keep
  `isStaffUserRole`; brand workspaces take only `CUSTOMER` accounts (`409 EMAIL_NOT_ELIGIBLE` when
  inviting, `403 INVITE_NEEDS_SHOPPER_ACCOUNT` when accepting). An invite to an email with no account
  registers a normal shopper account (`auth` → `registerFromCrmInvite`); the invite token proves the
  email. Invites stay email-bound, single-use, hashed and valid for 7 days.
- **Owner-only management.** `requireBrandOwnerInBrandWorkspace` (after `requirePermission`) guards
  inviting, revoking, creating/updating/deleting roles and changing or removing members: in a brand
  workspace only the brand's owner (`brandRepository.findOwnerUserId`) may do these, even if a staff
  role holds `members:invite`, `members:manage` or `roles:manage`. Everyone else gets
  `403 BRAND_OWNER_ONLY` and a denied entry (`owner_only`) in the brand activity log. Platform
  workspaces are unaffected.
- **Brand work inside the workspace.** `resolveBrandWorkspace` (`crm-access.middleware.ts`) is how
  a shopper who works for a brand reaches the brand dashboard routes (`/api/brands/me/...`,
  products, size standards, orders, logistics, tag reviews, outfit offers, overview, earnings,
  activity) without a second URL space: on a brand tenant host it requires an `ACTIVE` membership
  in that organization and marks the request with `res.locals.brandWorkspace`, which
  `buildBrandActor` copies into `actor.workspace`. `requireBrandWorker` is the owner-role routes'
  version: on the main site it is still `requireRole(BRAND_OWNER)`, on a brand tenant host it is
  `resolveBrandWorkspace`. A workspace that isn't linked to a brand (a platform or partner
  workspace) is `403`, an unknown subdomain `404`. The middleware only admits members; every
  permission decision is made per action by `requireBrandAccess` in
  `shared/utils/brand-guard.utils.ts` (see `../brands/README.md`), which re-reads the membership,
  so a member removed mid-request is refused. Bank accounts, withdrawals, brand profile edits and
  compliance routes don't use these middlewares and stay owner-only on the main site.
- **Brand permissions.** The staff-grantable keys from `BrandPermission` live in
  `BRAND_PERMISSION_CATALOG` (group "Brand workspace") and are seeded by the migration. They are
  selectable in a brand workspace only (`BRAND_WORKSPACE_SELECTABLE_PERMISSION_KEYS`); owner-only
  actions (bank details, withdrawals, staff and roles, verification, closing) are not keys at all.
- **Ready-made roles.** `createOrganizationWithClient` creates Manager, Order handler, Catalogue
  editor and Viewer (`BRAND_WORKSPACE_ROLE_PERMISSIONS`) next to Admin and Member whenever the
  workspace is linked to a brand, which covers both the owner's self-setup and the admin path. They
  are `isBuiltIn`, so they can't be edited or deleted: that needed no schema change and keeps the
  shipped permission sets predictable; the owner builds a custom role for anything else.
- **Removal and activity.** Permissions are read from the membership on every request, so setting a
  membership to `DEACTIVATED` ends access immediately, and `CRM_MEMBERSHIP_ENDED` is published. Staff
  invited, invite revoked, joined, role changed, removed, reactivated and role created/updated/deleted
  are written to the brand activity log in the same transaction as the change
  (`recordBrandStaffActivity`; it fails loudly if a brand-workspace change has no actor). Invited
  emails are stored masked.

**Creating an organization returns the same shape as the organization list.** `createOrganization` now returns the linked business name (`linkedBrandName`, or `null`) as well as the stored row. The admin Organizations page validates the create response against the list-row shape, so when the field was missing the check failed after the organization had already been saved and the form showed "Something went wrong" until the page was refreshed.

**Joining and leaving are announced as events.** Accepting an invite, whether as an existing
account or while registering, publishes `CRM_MEMBER_JOINED` (`crmAccessService.announceMemberJoined`),
so people who manage members are notified. Deactivating a membership, or removing the previous
owner after an ownership transfer, publishes `CRM_MEMBERSHIP_ENDED`, which clears that
organization's notifications from the person's bell. A role change alone publishes nothing. The
notifications module listens for these; this module never imports it, which keeps the dependency
one-way.

**Brand staff don't buy their own brand.** An active member of a brand workspace is refused when they check out, bag or swap in items of that brand (`STAFF_OWN_BRAND_PURCHASE` / `STAFF_OWN_BRAND_SWAP`, see `../brands/README.md`). Deactivating the membership lifts it.
