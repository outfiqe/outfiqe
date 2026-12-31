# Organizations (apps/admin)

## Purpose

Platform-level screen for onboarding new CRM tenant organizations. Deliberately separate from
`apps/admin/src/features/crm` — this is "create a new independent tenant," not anything scoped to
one tenant's own data, so it's gated on the platform `UserRole.ADMIN` role rather than any CRM
`Membership`/permission.

Onboarding is invite-only and identity-linked: a platform SUPERADMIN can only hand a new
organization to a business that already has an existing Outfiqe account (a `Brand`/`BrandMembership`
owner) — never an arbitrary email or a freshly created account. There's still no public self-serve
signup.

## Structure

- `api/organizationsSchemas.ts` — `Organization`/`OrganizationCreationSuggestion` Zod schemas mirroring the API's
  response shapes. `Organization` carries `linkedBrandId`/`linkedBrandName`;
  `OrganizationCreationSuggestion` carries `existingOrganizationForBrand`.
- `api/organizationsApi.ts` — `organizationsApi.list`/`.suggestFromBrand`/`.create`, thin `apiClient` calls against
  `GET /api/crm/organizations`, `GET /api/crm/organizations/suggest`, `POST /api/crm/organizations`.
  `.list` takes an optional `cursor` and returns a `{ organizations, nextCursor }` page — every
  tenant onboarded grows this list without bound, so `components/OrganizationsPage.tsx` reads it via
  `useInfiniteQuery` with a "Load more" button, the same pattern `AuditPage` uses, rather than one
  unbounded fetch. `.create` takes a single `{ name, subdomain, targetOwnerUserId, linkedBrandId }`
  input, gated server-side on `platform:organizations:manage` (see `crm-access/README.md` in
  `apps/api`) — listing/suggesting stay on the coarser platform-staff gate.
- `components/BusinessOwnerField.tsx` — the business picker for onboarding: the shared
  `@/components/BrandSearchField` with this screen's wording ("Business", "businesses"), backed by
  `brandsApi.search` (`apps/admin/src/lib/brandsApi.ts`).
- `components/GiveTrialModal.tsx` + `schemas/workspaceTrialForm.schema.ts` — the "Give free trial"
  form (days 1-365, staff seats 1-50, bounds from `WORKSPACE_TRIAL_LIMITS` in `@outfiqe/utils` so
  they match the API). `organizationsApi.grantTrial`/`.endTrial` call
  `POST`/`DELETE /api/crm/organizations/:id/trial`, gated server-side on
  `platform:organizations:manage`. The action itself lives on the tenant detail page (see
  `platform-metrics`, `TenantTrialSection`), where an admin already looks at a workspace.
- `components/OrganizationsPage.tsx` — list + inline create form: pick a business, review the
  auto-suggested (editable) subdomain and any organizations that business already owns, hit Create. The list can be searched by name or subdomain; the API does the matching.

Route: `apps/admin/src/routes/_authenticated.organizations.index.tsx` (`/organizations`). Uses the
`.index` suffix from the start — see `features/crm/README.md`'s non-obvious rationale for why a
bare `_authenticated.organizations.tsx` would silently become a layout-parent trap the moment any
nested route under `/organizations/*` is ever added. Sidebar entry added to `AdminSidebar.tsx`.

**Free trials:** Outfiqe onboards brands personally, so a trial is something an admin gives, never a
button the brand presses. An admin with `platform:organizations:manage` opens a brand workspace on
the tenant detail page, picks "Give free trial", enters the days and staff seats and confirms; the
brand owner is emailed. While it runs, the admin can end it early after a confirmation. A
workspace gets one trial, so the button is not offered again once one has ever been set.

## Funnel

**User-facing:** a platform admin opens Organizations, searches for a business already on Outfiqe,
picks it. A subdomain is suggested from the business's name (editable before submitting), and any
organizations that business already owns are shown plainly rather than hidden. Hitting Create makes
the organization immediately, but the picked business doesn't own it yet — they get the same
"you've been asked to become the owner" notification and accept/decline banner as any other
ownership transfer, and only become SUPERADMIN once they accept. The platform admin who created it
is removed from the organization entirely the moment that happens.

**Technical:** `BusinessOwnerField` → `brandsApi.search` → `GET /api/brands`. Once picked,
`organizations/api/organizationsApi.ts`'s `suggestFromBrand` → `GET /api/crm/organizations/suggest` (`apps/api`'s
`crm-access.controller.ts` → `.service.ts`'s `suggestOrganizationFromBrand`, which resolves the
brand's owner via `brandRepository.findOwnerUserId` and a candidate subdomain via
`slugifyHandle`/`withHandleSuffix`, the same collision-retry helpers `user.repository.ts` already
uses for handles). Submitting calls `POST /api/crm/organizations` with the resolved
`targetOwnerUserId` and the picked `linkedBrandId` — `crm-access.service.ts`'s `createOrganization` creates the org with the
calling staff member as its initial SUPERADMIN (unchanged from before), then creates a Membership
for the target owner and immediately kicks off an ownership transfer to them with
`removeSenderMembershipOnAccept: true`, reusing the existing ownership-transfer accept/decline flow
verbatim rather than inventing a second acceptance mechanism.

## Non-obvious rationale

- **Org creation still makes the calling staff member the initial SUPERADMIN — ownership moves to
  the real business only after they accept.** This isn't a new acceptance mechanism bolted onto
  organization creation; it's the same `OwnershipTransferRequest` flow (`crm-access` module) every
  other ownership handoff already uses, just triggered automatically as part of creation instead of
  a manual "Transfer ownership" click. Reusing it means the accept/decline UI, the email, and the
  audit trail are all already correct with zero new frontend surface for the business side.
- **`removeSenderMembershipOnAccept` is always `true` for this flow, never a choice the platform
  admin makes here** — unlike the manual "Transfer ownership" checkbox in `features/crm`, a platform
  staff member concierge-provisioning an organization for an external business has no legitimate
  reason to remain a member once the real owner takes over. See `crm-access`'s README for the full
  reasoning on why that decision is a choice in the manual transfer flow but not here.
- **The subdomain suggestion is always editable, never silently committed.** `Brand` has no slug
  field, so the suggestion is derived by slugifying the brand's name and retrying with a random
  suffix on collision (the exact same pattern `createWithUniqueHandle` already uses for `User.handle`)
  — but a slug collision or an undesirable auto-generated name is still possible, so the platform
  admin always sees and can override the final value before submitting.
- **An already-onboarded business is never blocked, only surfaced.** A real company can legitimately
  run more than one business needing its own separate CRM organization. `ownerExistingOrganizations`
  on the suggestion response is shown as a plain informational banner, not a hard stop — silently
  blocking it would be a false restriction, and silently allowing it with no visibility risks
  accidental duplicate onboarding.
- **The picked business is persisted as `Organization.linkedBrandId` at create time.** Every
  CRM area that reads real commerce data (Partners, Customers, deals, tickets, reporting) scopes
  it — orders, creator links, looks — by this brand id, so provisioning has to record it, not
  just use it to derive a subdomain. Unlike `ownerExistingOrganizations` (same owner, a
  _different_ brand — allowed, surfaced), linking the _same_ brand to a second organization is
  hard-blocked by a DB `@unique` and comes back as `BRAND_ALREADY_LINKED`; the page shows
  `existingOrganizationForBrand` as a warning banner before the staffer even submits.
- **The org list row shows linked-brand status** (`linked to <brand>` / `no linked brand`) so a
  platform admin can see at a glance which tenants are wired to real data and which are still
  shells.
- **`brandsApi.search` lives in `apps/admin/src/lib/`, not this feature.** It was already duplicated
  once between `features/gamification` and `features/platform-commission` before this feature
  existed; adding a third local copy here would have made that worse. This is the first time it's
  been pulled into a proper shared location — the other two call sites haven't been migrated to it,
  since consolidating pre-existing duplicates wasn't in scope for this change. The field itself now
  lives in `@/components/BrandSearchField`, shared with the Feature switches page.

## Form validation

The create form uses react-hook-form with `schemas/organizationForm.schema.ts`: a business must be picked and the subdomain must match the tenant subdomain rules from `@outfiqe/utils` (lowercase letters, numbers and hyphens, no hyphen at either end, up to 63 characters, not a reserved name). Picking a business fills the subdomain with the suggested one until the person edits it themselves. Messages show under the fields and a success toast follows a create.

## Owner hand-off

A brand's workspace created by Outfiqe staff stays headed by that staff account until the brand
owner accepts the ownership request, which expires after 7 days. The list API sends
`ownerHandoff` for every workspace still headed by staff, and `OrganizationCard` shows it under the
summary through `components/OwnerHandoffRow.tsx`: "Waiting for owner · expires <date>", "Hand-off
expired" or "No owner yet" (labels in `utils/ownerHandoff.utils.ts`, statuses from
`OWNER_HANDOFF_STATUS` in `@outfiqe/utils`). Staff with `platform:organizations:manage` also get
"Send to owner" (or "Resend" while one is waiting); it opens a confirm modal and calls
`POST /api/crm/organizations/:id/owner-handoff`, then refreshes the list. A brand with no owner
account shows "This brand has no owner account yet." The create form shows the same problem as soon
as such a business is picked and keeps Create disabled, because the API requires the brand owner as
the owner of a brand's workspace.

## Organization cards

`components/OrganizationCard.tsx` shows plan, status, brand, owner, members and last use. The whole card opens the tenant page for anyone with `platform:metrics:read`; without it the card is plain text, because that page would refuse them.
