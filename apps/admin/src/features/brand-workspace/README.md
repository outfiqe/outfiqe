# brand-workspace

## Purpose

Shared foundation for the Brand section of a brand workspace: the permission keys the UI checks, the access hook, and the gate every Brand page sits behind.

## Structure

- `constants/brandPermission.constants.ts`: brand permission keys and the API error codes the section reacts to.
- `hooks/useBrandWorkspaceAccess.ts`: tells whether the workspace is a brand workspace and whether the signed-in member holds a permission. Built on `useCrmPermissions`.
- `components/BrandPermissionGate.tsx`: shows a loading skeleton, an error banner, the page, or the no-access state.
- `components/BrandSectionNoAccess.tsx`: the "you don't have access" state, also used for workspaces that are not linked to a brand.
- `utils/brandErrorMessage.utils.ts`: turns `BRAND_SELF_DEALING` and `BRAND_PERMISSION_DENIED` into plain sentences, and `getBrandStaffErrorMessage` does the same for the staff codes (`BRAND_OWNER_ONLY`, `EMAIL_NOT_ELIGIBLE`, `INVITE_NEEDS_SHOPPER_ACCOUNT`, `SEAT_LIMIT_REACHED`, `TARGET_OWNER_NOT_ELIGIBLE`).
- `constants/brandStaff.constants.ts`: the role builder's two headed sections (Brand and CRM, each area with a plain label, one-line description and keys), the view key each write key needs, and the fixed list of owner-only things.
- `utils/brandRoleBuilder.utils.ts`: groups the catalogue by section and area, summarises a role by area, ticks and unticks dependent keys together, and builds the key list to save (always adds `org:read`, keeps the keys the form does not offer).
- `api/brandWorkspaceApi.ts` and `hooks/useBrandSeatUsage.ts`: seat usage (`used`, `limit`) from `GET /brands/me/workspace`.
- `components/BrandStaffPage.tsx`: the Staff page (`/brand/staff`), composed from the CRM `MembersSection` and `InviteSection` in brand mode, plus `BrandSeatUsage`.
- `components/BrandOwnerOnlyNote.tsx`: the fixed "only the brand owner can do these" list shown in the role builder.

## Funnel

User-facing flow: a member opens a workspace on a brand subdomain. The sidebar shows one "Workspace" section, grouped, with only the pages their role allows (a group with one allowed page shows as that page). Opening a page they may not see by URL shows a clear "no access" message. A brand workspace opens on the first Brand page the member can see (`resolveAdminLanding`), and the CRM section is hidden from members whose role holds no CRM permission. Paid CRM pages sit inside the same groups; while the CRM add-on is not active the owner sees them locked and staff do not see them (see `features/crm/README.md`). While an Outfiqe admin still heads the workspace (`isAwaitingBrandOwner` on `GET /crm/organization`), every Brand page shows "waiting for the brand owner" instead of permission errors.

Staff: the workspace owner sees "Staff" in the Team group (owner-only, so a staff role never shows it). The page lists each person with their role and status, shows seats in use, and lets the owner invite by email, change a role, and deactivate or reactivate. The CRM overview no longer manages staff in a brand workspace; it links the owner to Brand, Staff. The roles page switches to the Brand and CRM areas. The owner's own row shows only the Owner badge, with no role or deactivate controls. A member whose role holds `members:read` gets a read-only list; anyone else gets the no-access state.

Technical flow (Staff): `BrandStaffPage` -> `useBrandWorkspaceAccess` (`isWorkspaceOwner`, `canReadStaff`) -> `MembersSection` / `InviteSection` with `isBrandWorkspace` -> `/crm/members`, `/crm/invites`, `/crm/roles`; seats come from `GET /brands/me/workspace`.

Technical flow: page route -> `BrandPermissionGate` -> `useBrandWorkspaceAccess` -> `useCrmPermissions` -> `GET /crm/organization` (`linkedBrandId`, `viewerIsSuperAdmin`, `viewerPermissionKeys`).

## Non-obvious rationale

- A page the role can't view is hidden. On a page it can view, actions it can't take are shown disabled with the reason (`getBlockedReason` from `useBrandWorkspaceAccess`). Both are convenience only. Every brand endpoint enforces the same permissions server-side.
- The workspace owner (super admin) passes every permission check, mirroring the API.
- Staff, role and invite writes are owner-only in the API (`BRAND_OWNER_ONLY`), so brand mode shows controls only to the super admin even when a staff role holds `members:manage`, `members:invite` or `roles:manage`.
- `GET /crm/permissions` already returns brand keys only in brand workspaces, so the UI doesn't filter them by workspace type. In brand mode the role builder shows the Brand and CRM areas and leaves out owner-only keys (`roles:*`, `members:*`, `org:update`, `org:transfer_ownership`, `billing:manage`). CRM areas can be granted before the CRM add-on is active; the form says those pages need it. Ticking a write key also ticks its view key, and unticking a view key unticks the keys that need it. `org:read` is added on save because without it a staff member can't open the workspace at all (the ready-made roles carry it too).
- Seat usage has no CRM endpoint; it comes from `GET /brands/me/workspace`, which requires the `BRAND_OWNER` account. If that call fails (for example the onboarding admin before hand-off), the seat panel is left out and the page still works.

## Follow-ups

- The API has no hard remove for a staff member. Deactivating ends access immediately and frees the seat, so the page offers Deactivate and Reactivate.
- Seat usage is only readable by the brand owner account; a CRM-level seat read would let the onboarding admin see it too.

Product-level follow-ups (thrift fields, fit ranges, delete) are listed in `brand-products`.
