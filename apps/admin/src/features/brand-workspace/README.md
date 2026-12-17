# brand-workspace

## Purpose

Shared foundation for the Brand section of a brand workspace: the permission keys the UI checks, the access hook, and the gate every Brand page sits behind.

## Structure

- `constants/brandPermission.constants.ts`: brand permission keys and the API error codes the section reacts to.
- `hooks/useBrandWorkspaceAccess.ts`: tells whether the workspace is a brand workspace and whether the signed-in member holds a permission. Built on `useCrmPermissions`.
- `components/BrandPermissionGate.tsx`: shows a loading skeleton, an error banner, the page, or the no-access state.
- `components/BrandSectionNoAccess.tsx`: the "you don't have access" state, also used for workspaces that are not linked to a brand.
- `utils/brandErrorMessage.utils.ts`: turns `BRAND_SELF_DEALING` and `BRAND_PERMISSION_DENIED` into plain sentences.

## Funnel

User-facing flow: a member opens a workspace on a brand subdomain. The sidebar shows a "Brand" section with only the pages their role allows. Opening a page they may not see by URL shows a clear "no access" message.

Technical flow: page route -> `BrandPermissionGate` -> `useBrandWorkspaceAccess` -> `useCrmPermissions` -> `GET /crm/organization` (`linkedBrandId`, `viewerIsSuperAdmin`, `viewerPermissionKeys`).

## Non-obvious rationale

- Hiding navigation and buttons is convenience only. Every brand endpoint enforces the same permissions server-side.
- The workspace owner (super admin) passes every permission check, mirroring the API.

## Follow-ups

Pages for the next slice: returns, pickups, pickup locations, tag reviews, outfit offers, earnings, discounts, size standards, product creation and the order cancellation request.
