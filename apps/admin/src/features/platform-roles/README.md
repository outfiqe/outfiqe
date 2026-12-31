# platform-roles (admin)

## Purpose

The co-founder-only UI for defining platform staff roles and assigning them — the platform-side
counterpart to the CRM's `features/crm` Roles & Members screens, rendered on the admin Team page
instead of its own nav entry.

## Structure

- `api/platformRolesApi.ts` / `api/platformRolesSchemas.ts` — `platformRolesApi` and its Zod response shapes, hitting
  `/api/platform/{roles,permissions,team}` (see `apps/api/src/modules/platform-roles`).
- `components/PlatformRolesSection.tsx` — role list plus a create/edit/delete modal with a grouped permission
  checkbox matrix sourced from `GET /platform/permissions`. Same UX as the CRM's `RolesSection.tsx`,
  minus tenant-only concepts (no org rename, no ownership transfer, no per-viewer permission
  subsetting — every caller who reaches this component is already a co-founder, gated by
  `TeamPage.tsx`, so there's nothing to disable).
- `components/PlatformTeamSection.tsx` — active platform staff list with a role `<Select>` and an
  activate/deactivate button per row, mirroring the CRM's `MembersSection.tsx`. From 6 people up, `LoadedRecordList` (`src/components`) adds a search box and status chips with counts.

## Funnel

**User-facing:** a co-founder opens Admin → Team. Alongside the existing invite form and invite
list, they now see the role list (create/edit/delete) and the current staff roster (reassign role,
deactivate). Everyone else sees only their own read-only view of the team page — this UI never
renders for a non-co-founder.

**Technical:** both sections call `platformRolesApi`, which hits the co-founder-gated
`/api/platform/roles` and `/api/platform/team` endpoints. The real access boundary is server-side
(`requireCoFounder` on every write); hiding this UI for non-co-founders in `TeamPage.tsx` is just
UX, the same "hiding the form is UX, not the security boundary" stance `features/team/README.md`
already states for the invite form.

## Form validation

The role modal uses react-hook-form with `schemas/platformRoleForm.schema.ts` (name 2-50 characters, at least one permission), so an empty form shows its messages instead of a silently disabled button. Create, edit and delete each show a success toast.
