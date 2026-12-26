# workspace-switcher

## Purpose

Lets a person who belongs to several workspaces jump between them from the app header.

## Structure

- `api/`: schema and client for `GET /crm/my-workspaces`.
- `hooks/useMyWorkspaces.ts`: cached query.
- `components/WorkspaceSwitcher.tsx`: popover with one link per workspace; renders nothing with fewer than two workspaces or if loading fails. Below `sm` the button shows only its icon and keeps the name "Switch workspace".

## Funnel

User-facing flow: open the switcher in the header, pick a workspace, land on its CRM home.

Technical flow: component -> hook -> `workspacesApi` -> `/crm/my-workspaces` (ACTIVE memberships only, bounded). Links use `buildTenantWorkspaceUrl`, since each workspace lives on its own subdomain.
