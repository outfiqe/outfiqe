# CRM (apps/admin)

## Purpose

The visible screens for Outfiqe's internal CRM. Lets a staff member with CRM access view the
organization, see and manage CRM members, invite anyone by email (existing staff accept in-session;
brand-new people register from the invite email), accept a CRM invite,
manage the organization's paid subscription, browse the tenant brand's Partners (creators) and
Customers (shoppers), run a deal pipeline, log activities/tasks, work support tickets, and build
custom roles from the permission catalog, search across every CRM entity, read pipeline and
support reports, and review the organization's audit log — against the `/api/crm/*` endpoints in
`apps/api/src/modules/crm-access` (tenant/PBAC, ownership transfer, custom roles),
`apps/api/src/modules/crm-billing` (subscription), `apps/api/src/modules/crm-relationships`
(Partners/Customers), `apps/api/src/modules/crm-pipeline` (stages & deals),
`apps/api/src/modules/crm-activities` (activities, tasks, timeline),
`apps/api/src/modules/crm-tickets` (support), `apps/api/src/modules/crm-reporting`
(search + reports), and `apps/api/src/modules/crm-audit` (audit log).

## Structure

- `constants/crmPageContent.ts` — the title, description and table headers of each CRM page. A page and its
  loading skeleton both read from here, so the two cannot drift apart.
- `components/CrmSkeletons.tsx` — the loading placeholders that copy each CRM page's real layout: the in-page ones
  (billing, reports, roles, detail pages) plus one route-level skeleton per page. It is light on
  purpose: it imports no page, so the router can show it while the page code is still downloading.
- `api/crmSchemas.ts` — Zod schemas/types mirroring the API's response shapes
  (`Organization`, `Role`, `MembershipSummary`, `OrganizationInviteSummary`), the same "mirror
  the backend, parse on the way in" pattern as `features/team/api/teamSchemas.ts`.
- `api/crmApi.ts` — `crmApi`, thin `apiClient` calls + schema `.parse()`, one function per
  `/api/crm/*` endpoint this UI uses.
- `components/CrmPage.tsx` — the page shell: organization banner + `MembersSection` + `InviteSection`, each
  hidden entirely in a brand workspace (staff live at Brand, Staff; the owner gets a link there), and otherwise shown only if the viewer's own CRM role actually carries `members:read`/`members:invite`
  (`organization.viewerIsSuperAdmin`/`viewerPermissionKeys` from `GET /api/crm/organization` —
  see "Non-obvious rationale"). A role with neither (e.g. the built-in Member role) sees an
  explicit "nothing here for your role yet" message instead of a blank page. Once the organization
  has loaded it also shows a "Take the tour" link in the header and mounts
  `features/product-tour`'s `CrmDashboardTour` — see that feature's own README.
- `hooks/useMemberActions.ts` — the member queries, role and status mutations, ownership transfer state and the rules for who can change what. `MembersSection` only renders what it returns.
- `components/MembersSection.tsx` — member list, role `Select`, deactivate/reactivate button per row, plus a
  "Transfer ownership" button on any `ACTIVE`, non-SUPERADMIN row (shown only when the viewer
  themselves is the SUPERADMIN and no transfer is already pending — takes `viewerIsSuperAdmin`/
  `hasPendingOwnershipTransfer` as props from `CrmPage`, since it otherwise only fetches the
  member/role lists itself). Disables the role `Select` and deactivate/reactivate button on the
  SUPERADMIN's own row rather than letting the user hit the API's `SUPERADMIN_MEMBERSHIP_LOCKED`
  403, and on **the viewer's own row** (matched on `useAuth()`'s user id against `member.userId`)
  rather than letting them hit `MEMBERSHIP_SELF_UPDATE_FORBIDDEN` — the row also carries a short
  "you can't change your own role" note. Every other role change routes through a `ConfirmModal`
  first (the raw `Select` change only stages `{ member, nextRoleId }`; the controlled `value` snaps
  back until the mutation succeeds). A successful role or status change invalidates both
  `["crm-members"]` and `["crm-organization"]` so the sidebar's viewer context/nav can't lag a
  member's own permission change. From 6 members up, `LoadedRecordList` (`src/components`) adds a search box and status chips with counts.
- `components/OwnershipTransferBanner.tsx` — renders from `organization.pendingOwnershipTransfer`: Accept/
  Decline for the recipient (matched against `useAuth()`'s current user id), a Cancel option for
  the SUPERADMIN who sent it, nothing for anyone else.
- `components/InviteSection.tsx` — invite form (email + role) and the pending-invites list with revoke. From 6 invites up, `LoadedRecordList` (`src/components`) adds a search box and status chips with counts.
- `components/AcceptInvitePage.tsx` — the screen an already-logged-in staff member with no CRM access lands
  on after clicking the link in their invite email, mirroring
  `features/auth/components/RegisterInvitePage.tsx`'s loading/invalid/valid state-machine shape. Once the
  accept call succeeds, it also re-fetches `/api/auth/me` and pushes the result into
  `AuthContext` via `updateUser` — see "Non-obvious rationale" for why.
- `components/CrmInviteRegisterPage.tsx` — the public counterpart for an invitee who has **no** Outfiqe
  account. `inviteMember` points the email at `/crm/invites/register` instead of
  `/crm/invites/accept` in that case. It reads `authApi.getCrmInvite(token)` for the org/role,
  collects name + phone + password (mirroring `RegisterInvitePage`), asks for acceptance of the
  published documents (`features/auth/components/SignupAgreementField.tsx`), then
  `authApi.registerFromCrmInvite(...)` — which creates the account + tenant membership and issues a
  session server-side. On success it `setAccessToken`s and does a hard `window.location.assign("/crm")`
  so `AuthProvider` re-initialises signed-in. Its route (`routes/crm.invites.register.tsx`) sits
  **outside** the `_authenticated` layout — a brand-new user has no session yet.
- `upgrade/` — the paid add-on's storefront for a brand workspace whose CRM is not active
  (`advancedFeaturesEnabled` false on `GET /api/crm/organization`). `components/CrmUpgradePage.tsx`
  (`/crm/upgrade`, owner only) explains the seven paid features in plain language, lists the plan
  catalog (`billing/components/PlanComparison.tsx`) and opens the existing `PlanCheckoutModal`
  from one primary button; a link goes on to `/crm/billing`. `constants/crmBenefits.ts` is the one
  list of paid features (path, name, copy): the upgrade page, the redirect and the sidebar locks all
  read it, so a page is "paid" exactly when it appears there. `?feature=<name>` puts that feature
  first; unknown values are ignored (`utils/crmFeature.utils.ts`). A brand that had the CRM before
  gets renewal wording (`utils/upgradePageText.utils.ts`). `components/CrmUpgradePromoCard.tsx`
  is the dismissable card on Brand > Overview (owner of a lapsed brand workspace only);
  `hooks/useCrmPromoDismissal.ts` remembers the dismissal per organization id in `localStorage`
  (`utils/promoDismissal.utils.ts` swallows storage errors, so a blocked store just means the card
  reappears).
- `hooks/useCrmOrganizationQuery.ts` — the one `["crm-organization"]` query (no retry, 5-minute
  stale time) shared by the sidebar, the app shell header, the home redirect and `CrmLockGuard`.
- `billing/api/billingApi.ts` / `billing/api/billingSchemas.ts` — `crmBillingApi` (`getOverview`/`listInvoices`/`checkout`/
  `payInvoice`/`verifyInvoice`/`cancel`) + Zod mirrors of `/api/crm/billing/*` responses.
- `billing/components/BillingPage.tsx` / `billing/components/BillingSection.tsx` — plan + seat + status card, invoice history table,
  outstanding-renewal-invoice "Pay now" banner, and a "Cancel renewal" action. `billing/components/PlanCheckoutModal.tsx`
  is the plan/seats/gateway picker; on submit it calls `checkout` (or `payInvoice` for an existing
  renewal invoice) and hands the redirect to `billing/utils/paymentRedirect.ts`.
- `billing/utils/paymentRedirect.ts` — turns a checkout redirect into a real navigation: `window.location` for
  Khalti's REDIRECT mode, an auto-submitted hidden `<form>` for eSewa's FORM_POST mode. This is a
  deliberate near-duplicate of `apps/web/src/features/payments/paymentRedirect.utils.ts`; lift both
  into `packages/utils` the next time payment redirects are touched in `apps/web`.
- `billing/components/BillingReturnPage.tsx` — the page the gateway redirects back to; reads `?invoiceId`, calls
  `verifyInvoice` server-side, and reports COMPLETE / PENDING / FAILED.
- `billing/components/PlanGateBanner.tsx` — shown above CRM content when `organization.advancedFeaturesEnabled` is
  false (trial ended, no active subscription), linking to `/crm/billing`.
- `components/ImpersonationActivityBanner.tsx` — mounted in `AppShell` for the whole CRM area (not just
  `CrmPage`). Renders from `organization.activeImpersonation`, branching on
  `organization.viewerIsImpersonating` since the same active session looks different depending on
  who's looking: an ordinary tenant member sees "**X** from Outfiqe support is currently
  accessing this workspace" (viewer isn't the one impersonating); the platform staff member
  themself — landed here via the Impersonation screen's "Open" hand-off — sees "You're viewing
  this workspace as **X**" instead, and always gets "End session" regardless of their own
  permissions, since ending your own support session isn't an org permission. Either way,
  "View activity" expands the `/crm/organization/impersonation-log` history on demand, and a
  tenant member with `org:update` (or the impersonator) can end it →
  `POST /crm/organization/end-impersonation`. Renders nothing when no session is active.
- **Navigation lives in the app shell, not a per-page strip.** `AdminSidebar`
  (`components/AdminSidebar.tsx`) renders a flat "CRM" section — Overview / Partners / Customers /
  Contacts / Sales board / Tasks / Customer tickets / Reports / Roles / Audit / Billing — for platform
  staff and workspaces not linked to a brand (brand members get the grouped section, see "Lapsed CRM
  in a brand workspace"). It is filtered by
  `isCrmSubItemVisible` (`components/AdminSidebar.utils.ts`): the viewer's permission keys (or org
  SUPERADMIN), and, for the brand-scoped items (Partners, Customers, Billing), whether the resolved
  organization has a `linkedBrandId` at all. **The whole CRM section is hidden when the resolved org
  is the platform org** (`shouldShowCrmSection` — `crmOrganization.isPlatformOrg`): the platform org
  isn't a tenant, so Contacts/Pipeline/Tasks/Customer tickets/Reports have nothing behind them, and platform
  team/role management is a seed-time concern (`bootstrap-platform-crm.ts`). The `/crm/*` routes
  still resolve by URL for the rare case of granting a new platform admin. Mirror-image on the
  other side: the **"Platform" section shows only in the platform context** (`shouldShowPlatformSection`
  — `hasPlatformAccess && crmOrganization.isPlatformOrg !== false`), so a platform admin who is also
  a member of a tenant org doesn't see platform tools while on that tenant's subdomain; it stays
  visible while the org is still resolving so the nav never flashes out. The sidebar fetches
  `GET /api/crm/organization` on the shared `["crm-organization"]` query key (5-minute `staleTime`),
  so React Query dedupes it against the pages that already use it. `AppShell`
  renders the two-tone `CRM` wordmark + `<CrmSearchBox>` centered in the header on `/crm/*` routes
  (excluding `/crm/invites/accept`). The pages themselves render only their own content plus, where
  relevant, `PlanGateBanner`. `useTanStackSidebarNavigation` supplies an `isActive` that matches
  `/crm` exactly (not as a prefix) so "Overview" isn't lit up on every sub-route.
- `audit/api/auditApi.ts` / `audit/api/auditSchemas.ts` / `audit/components/AuditPage.tsx` — the Audit tab (`audit:read`): a
  reverse-chronological table (when / who / action / details) of the organization's security
  changes, `useInfiniteQuery` with a "Load more" cursor button, loading / error / empty states.
- `components/CrmSearchBox.tsx` — the always-present global search (it fills the header's free space on phones and caps at 18rem, so the header never widens a 360px page; the results list is capped to the screen width) (`Autocomplete`, `useDebouncedValue`),
  hitting `GET /api/crm/search`. Results are grouped by entity (Partners / Customers /
  Opportunities / Tickets); selecting one opens that exact record (`/crm/partners/$creatorId`,
  `/crm/customers/$userId`, `/crm/pipeline/$dealId`, `/crm/support/$ticketId`). Renders nothing
  for a viewer holding none of the four per-entity read permissions (the endpoint would 403).
- `reporting/api/reportingApi.ts` / `reporting/api/reportingSchemas.ts` — `crmReportingApi` (`getPipelineReport`,
  `getTicketReport`, `getOverviewReport`, `search`) + Zod mirrors of `/api/crm/reports/*` and
  `/api/crm/search`.
- `reporting/components/CrmOverviewSection.tsx` — the analytics band at the top of `CrmPage` (`/crm`), shown to a
  viewer with `reports:read` (or SUPERADMIN) when advanced CRM features are enabled. One
  `GET /api/crm/reports/overview` call feeds a `StatCard` KPI row (open pipeline value / open
  deals / won value / open tickets / mean time to resolve / tasks due today) plus two
  `<ChartCard>`s from `@outfiqe/design-system`: a `<TrendChart>` of activities logged per day
  over 30 days and a horizontal `<BarSeries>` of open deal value by stage. Loading / empty /
  error states per the shared `ChartCard`.
- `reporting/components/ReportsSection.tsx` / `reporting/components/ReportsPage.tsx` — the Reports tab (`/crm/reports`). Pipeline card:
  open/won/lost stat tiles + a hand-rolled horizontal bar per open stage. Ticket card: open /
  resolved / mean-time-to-resolve tiles + a status-breakdown bar list. Each card has its own
  loading skeleton, error banner, and an explicit "not enough data yet" state. (Migrating these
  hand-rolled bars onto the shared `<BarSeries>` / `<StatCard>` primitives that
  `CrmOverviewSection` now uses is a deferred follow-up — see "Non-obvious rationale".)
- `roles/components/RolesSection.tsx` / `roles/components/RolesPage.tsx` — the Roles tab: an organization-rename card (shown to a
  viewer with `org:update`) plus the role list. Built-in roles show a badge and no controls;
  custom roles get Edit / Delete for a viewer with `roles:manage`. The role modal is a
  grouped permission-checkbox matrix (design-system `Checkbox`) built from `GET /crm/permissions`,
  with `platform:access` and `org:transfer_ownership` filtered out client-side (the API rejects
  them too). Delete surfaces the API's `ROLE_IN_USE` / `ROLE_IS_BUILT_IN` message inline.
- `relationships/api/relationshipsApi.ts` / `relationships/api/relationshipsSchemas.ts` — `crmRelationshipsApi`
  (`listPartners`/`getPartner`/`listCustomers`/`getCustomer`) + Zod mirrors of
  `/api/crm/partners*` and `/api/crm/customers*`.
- `relationships/components/PartnersPage.tsx` / `relationships/components/CustomersPage.tsx` — searchable, offset-paginated tables drawn inside the shared `RecordList` (`renderRecords`) with a loading
  skeleton, an error banner with "Try again", a distinct "not linked to a brand" empty state, and a plain "no
  partners/customers yet" empty state. Search is debounced via `useDebouncedValue`
  (`@outfiqe/hooks`).
- `contacts/api/contactsApi.ts` / `contacts/api/contactsSchemas.ts` — `crmContactsApi`
  (`listContacts`/`getContact`/`createContact`/`updateContact`/`deleteContact`) + Zod mirrors of
  `/api/crm/contacts*`.
- `contacts/components/ContactsPage.tsx` / `contacts/components/ContactFormModal.tsx` — the manually-managed contact list (search +
  lifecycle-stage filter chips + offset pagination, in a table inside the shared `RecordList`) and the create/edit modal (name, email, phone,
  company, title, stage, source, comma-separated tags, owner from the members list, notes). The
  modal mounts only while open, so its form always starts from the current contact. Unlike
  Partners/Customers, Contacts is not brand-scoped, so its sidebar item has no `requiresLinkedBrand`.
- `contacts/components/ContactDetailPage.tsx` — one contact's page, opened from their name in the list:
  how to reach them, the relationship, notes and tags, plus Edit and Delete gated on
  `contacts:write` / `contacts:delete`.
- `relationships/components/PartnerDetailPage.tsx` / `relationships/components/CustomerDetailPage.tsx` — per-product breakdown + recent attributed
  orders (partner) / recent order history (customer), reached from a list row.
- `pipeline/api/pipelineApi.ts` / `pipeline/api/pipelineSchemas.ts` — `crmPipelineApi` (stage CRUD + reorder, deal CRUD) +
  Zod mirrors of `/api/crm/pipeline/*` and `/api/crm/deals`.
- `pipeline/components/PipelinePage.tsx` — a `KanbanBoard` (`@outfiqe/components`) of stages → deals. `deals:write`
  gets a "New deal" button (`pipeline/components/DealFormModal.tsx`, with `PartnerSearchField` — a debounced,
  type-to-search picker over `crmRelationshipsApi.listPartners`'s `q` param, not a fixed page of
  options, since a brand can have far more than one page of partners); `pipeline:configure` gets
  "Configure stages" (`pipeline/components/StageConfigModal.tsx` — add / rename-less delete / drag-or-arrow reorder via
  `useDragReorder`). The board itself is passed `disabled={!canWriteDeals || moveDeal.isPending}`
  (see `KanbanBoard`'s own README for why) and a failed move surfaces as a toast instead of
  silently reverting. Moving a card patches the deal's `stageId`. Clicking a card opens the
  opportunity's own page; the card link is `draggable={false}` so a drag still moves the card
  instead of dragging the link.
- `pipeline/components/DealDetailPage.tsx` — one opportunity's page (`/crm/pipeline/$dealId`):
  its facts, a link to the partner, the timeline, and Edit and Delete gated on `deals:write` /
  `deals:delete`.
- `activities/api/activitiesApi.ts` / `activities/api/activitiesSchemas.ts` — `crmActivitiesApi` (timeline, log activity, task
  CRUD) + Zod mirrors of `/api/crm/timeline`, `/api/crm/activities`, `/api/crm/tasks`.
- `activities/components/TimelineSection.tsx` — the merged Timeline (logged activity + live order rows) with an inline
  "log a note/call/message/email" composer, embedded on `PartnerDetailPage` / `CustomerDetailPage` / `DealDetailPage`.
  Shows a notice when the response is `partial`.
- `activities/components/TasksPage.tsx` — the Tasks tab: a list of due-dated tasks with an overdue badge and a
  complete checkbox, plus a "New task" modal with an assignee picker (needs `members:read`). It can be searched by task or teammate, and the due chips show how many tasks match (`useTaskCounts`).
- `tickets/api/ticketsApi.ts` / `tickets/api/ticketsSchemas.ts` — `crmTicketsApi` (list, get-with-comments, create,
  status change, assign, comment) + Zod mirrors of `/api/crm/tickets*`.
- `tickets/components/TicketDetailPage.tsx` — one ticket's page (`/crm/support/$ticketId`): what was
  reported with links to the customer or partner, `TicketHandlingSection.tsx` (forward-only status
  buttons, assignee `<Select>`) and `TicketCommentsSection.tsx` (internal comment thread).
- `tickets/components/TicketsPage.tsx` — the Customer tickets page (route `/crm/support`, titled
  "Customer tickets" so it isn't confused with the support requests brands send to Outfiqe): a
  ticket list on the shared record list, with search, status filter chips that show counts
  (`hooks/useTicketCounts.ts`, `utils/ticketStatusFilter.utils.ts`), assignee and date filters;
  clicking a row opens that ticket's page. "New ticket" modal collects type / title / description / a customer
  picked via `CustomerSearchField` (the same debounced-search pattern as `PartnerSearchField`, over
  `crmRelationshipsApi.listCustomers`). "New ticket", the status buttons, and the comment form are
  all gated on `tickets:write`; the assignee `<Select>` is gated on the stricter `tickets:manage`
  (`TicketDetailPage` computes both and passes them down as `canWrite`/
  `canManageAssignee`) — matching what the corresponding routes actually require server-side
  (`crm-tickets.routes.ts`), not just hiding the "New ticket" button while leaving every other
  control interactive for a read-only viewer. The
  status filter is URL-bound via `@/lib/useSearchFilter` (`?status=`, default "all" omitted;
  `_authenticated.crm.support.index.tsx` declares the `validateSearch`).
- `utils/format.utils.ts` — `formatRupees` / `formatDate` / `formatDateTime` / `formatDuration`
  (seconds → `2h 15m` / `3d 4h` / `—`), shared by every CRM screen instead of a per-file copy.

Routes: `_authenticated.crm.index.tsx` (`/crm` → `CrmPage`),
`_authenticated.crm.invites.accept.tsx` (`/crm/invites/accept` → `AcceptInvitePage`),
`_authenticated.crm.billing.index.tsx` / `_authenticated.crm.billing.return.tsx`,
`_authenticated.crm.partners.index.tsx` (`/crm/partners` → `PartnersPage`),
`_authenticated.crm.partners.$creatorId.tsx` (`→ PartnerDetailPage`),
`_authenticated.crm.customers.index.tsx` (`/crm/customers` → `CustomersPage`),
`_authenticated.crm.customers.$userId.tsx` (`→ CustomerDetailPage`),
`_authenticated.crm.contacts.index.tsx` (`/crm/contacts` → `ContactsPage`),
`_authenticated.crm.contacts.$contactId.tsx` (`→ ContactDetailPage`), and
`_authenticated.crm.pipeline.index.tsx` (`/crm/pipeline` → `PipelinePage`),
`_authenticated.crm.pipeline.$dealId.tsx` (`→ DealDetailPage`),
`_authenticated.crm.tasks.index.tsx` (`/crm/tasks` → `TasksPage`),
`_authenticated.crm.support.index.tsx` (`/crm/support` → `TicketsPage`),
`_authenticated.crm.support.$ticketId.tsx` (`→ TicketDetailPage`),
`_authenticated.crm.roles.index.tsx` (`/crm/roles` → `RolesPage`),
`_authenticated.crm.reports.index.tsx` (`/crm/reports` → `ReportsPage`),
`_authenticated.crm.audit.index.tsx` (`/crm/audit` → `AuditPage`) — the `.index`
suffix on the leaf routes is load-bearing, not stylistic: without it, TanStack Router's file-based
convention treats `_authenticated.crm.tsx` as a layout parent for anything under `crm.*`
(including the accept route), and since `CrmPage` renders no `<Outlet/>`, the accept route would
never actually display (see the "Non-obvious rationale" section below). Both routes sit under the
existing `_authenticated` layout — accepting an invite still requires the caller to already be
logged in (`requireAuth`), it just isn't gated by `requirePermission` since accepting
is the action that grants the permission. Sidebar entry lives in `AdminSidebar.tsx`'s
`CRM_NAV_SECTIONS` — the one section always shown regardless of `hasPlatformAccess`, since CRM is
exactly what tenant-org-only staff are meant to reach (see `crm-access`'s README for the
`requirePlatformAccess`/`hasPlatformAccess` gating the rest of the sidebar goes through).

## Lapsed CRM in a brand workspace

Brand tools are free; the CRM is a paid add-on. A brand workspace member (platform staff excepted)
sees one grouped sidebar section that mixes both (`components/brandWorkspaceNavSection.ts`):
Overview and Orders, then Catalogue, Fulfilment, Creators, Finance, Team, Customers and Sales. The
order is the same whether or not the CRM is paid for. With `advancedFeaturesEnabled` false the owner
sees paid pages locked (a "Pro" badge on a fully locked group, or on the locked item in a mixed
group) and staff do not see them at all. Roles, Audit and Billing stay free. The CRM's own `/crm`
page is listed as "CRM overview" at the top of Sales, only while the CRM is active.

A locked link keeps its real address. `components/CrmLockGuard.tsx` (in the `_authenticated` layout)
sends the owner from any CRM page except billing, roles, audit, invite acceptance and the upgrade
page to `/crm/upgrade?feature=<name>`, and sends staff to their first Brand page
(`resolveCrmLockRedirect` in `adminLanding.ts`). Once the add-on is active, `/crm/upgrade` redirects
to `/crm`. The header's CRM search is left out while locked because it calls a paid endpoint.
No Brand API route is gated on the CRM add-on; only the `crm-*` feature routes use
`requireAdvancedCrmFeatures`. The locks here are presentation only: the API is what protects the
data. The header label shows the brand's name instead of "Workspace" for brand workspaces.

- **The audit log stays free, but one detail in it is paid.** The person panel's 30-day work summary
  comes from a paid report, so `useTeamMemberRecentWork` asks for it only while the CRM is active.
- **The guard also checks the page still on screen, not only the address.** The router updates the
  address before the next page has loaded, so without that check the paid page mounts, and calls its
  API, while the upgrade page is loading.

## Funnel

**User-facing:** a staff member with `members:invite` opens CRM → Invite a staff member, enters
an existing colleague's email and picks a role, hits Send. That colleague gets a real email (via
the existing `sendEmail`/Gmail pipeline) with a link into `/crm/invites/accept?token=...`; opening
it while logged in immediately grants them access and lets them continue into `/crm`.

**Technical:** `CrmPage`/`MembersSection`/`InviteSection` → `crm-access/api.ts` (`apiClient`) →
`apps/api`'s `/api/crm/*` routes → `crm-access.controller.ts` → `.service.ts` → `.repository.ts`
→ Postgres. Every list is a plain `useQuery`; every mutation invalidates its list's query key on
success and surfaces the API's error message via `getErrorMessage`/`toast.error` (or an inline
`FormBanner` for the invite form, matching `TeamPage.tsx`'s convention).

## Non-obvious rationale

- **`CrmOverviewSection` is gated on `advancedFeaturesEnabled` client-side, not just on
  `reports:read`.** `/api/crm/reports/overview` sits behind `requireAdvancedCrmFeatures` (402 when
  the trial has lapsed with no subscription), so rendering it for a lapsed tenant would just show
  an error banner under the `PlanGateBanner` that already explains the situation. The Reports tab
  (`/crm/reports`) has the same backend gate; its route-level handling covers that case there.
- **`ReportsSection`'s hand-rolled bars weren't migrated to `<BarSeries>` in the same change that
  added `CrmOverviewSection`.** `reporting/components/ReportsSection.integration.test.tsx` asserts against the current
  bar-row DOM, and the migration is pure visual refactor with no behaviour change — deferring it
  keeps the Overview change focused and low-risk. The shared primitives
  (`@outfiqe/design-system`'s `StatCard` / `BarSeries` / `TrendChart` / `ChartCard`) are proven
  by `CrmOverviewSection`; the follow-up is to point `ReportsSection` at them and rewrite that
  test.
- **`GET /api/crm/organization` returns the viewer's own permission context alongside the
  organization** (`viewerIsSuperAdmin`, `viewerRoleName`, `viewerPermissionKeys` —
  `crm-access.utils.ts`'s `toOrganizationWithViewerContext`, populated from the `Membership`
  `requirePermission("org:read")` already resolved onto `res.locals.crmMembership`, no extra
  query). `CrmPage` uses it to hide `MembersSection`/`InviteSection` entirely for a role that
  can't use them, rather than rendering the section and letting it fail with a
  "You do not have permission to do this" error — a Member (built-in role) genuinely has no
  `members:read`/`members:invite`, and showing a control guaranteed to reject every request is
  worse than not showing it, the same reasoning the SUPERADMIN-row-disabling bullet below already
  applies to `MembersSection`'s own controls.
- **CRM chrome (the sidebar section, the header wordmark + search) lives in `AppShell` /
  `AdminSidebar`, not a `_authenticated.crm.tsx` layout route.** A layout route would be the
  natural home for shared chrome, but adding `_authenticated.crm.tsx` turns it into the parent of
  _every_ `/crm/*` route — including `/crm/invites/accept`, which a not-yet-a-member is on and must
  not see CRM chrome for. `AppShell` gates the header block on `pathname.startsWith("/crm") &&
!pathname.startsWith("/crm/invites/accept")`, and the sidebar CRM section is always present (its
  items just 404-guard themselves like any other admin route) — no routing-structure risk, and the
  routes stay flat leaf files.
- **`advancedFeaturesEnabled` rides on `GET /api/crm/organization`, not a separate billing fetch.**
  `crm-access`'s org-context response calls `crmBillingService.resolveAdvancedFeaturesForOrganization`,
  so `CrmPage` already knows whether to show `PlanGateBanner` without every viewer needing
  `billing:read`. The dedicated `BillingSection` still fetches `GET /api/crm/billing` for the full
  plan/seat/invoice detail, gated on `billing:read`.
- **`components/CrmPage.integration.test.tsx`'s render wrapper mounts a real `RouterProvider`**, not just a
  `QueryClientProvider`, because `CrmPage` now renders `<Link to="/crm/billing">` (directly and via
  `PlanGateBanner`). The wrapper builds a one-route memory router whose root component renders the
  test's `children`, the same minimal-router pattern `components/AcceptInvitePage.integration.test.tsx` and
  `billing/components/BillingReturnPage.integration.test.tsx` already use.
- **`AdminSidebar` always shows the CRM nav item to any signed-in admin-role user, regardless of
  which subdomain they're currently on or whether they have a membership there** — CRM access is
  tenant/subdomain-scoped, and the sidebar has no cheap way to know in advance whether the
  currently-resolved organization is one the viewer belongs to (that's exactly what
  `GET /api/crm/organization` determines, fetched only once `CrmPage` itself mounts). Lifting that
  query up to a shared layout so the sidebar could hide the link ahead of time would mean firing it
  on every admin page load, not just CRM ones — not worth the added request for what's a narrow
  edge case (visiting the wrong tenant's subdomain by URL). Instead, `CrmPage` detects the specific
  `FORBIDDEN` error from that fetch and swaps in a message pointing the viewer at checking they're
  on the right organization's subdomain, rather than the generic "You do not have permission to do
  this."
- **`apps/admin`'s login gate (`AuthContext.tsx`) accepts `BRAND_OWNER` accounts, not just
  `UserRole.ADMIN`.** A CRM organization can now be handed off to an existing business's own login
  (`features/organizations`'s business-picker onboarding) — that account has to actually be able to
  sign into `apps/admin` to see and accept the ownership transfer, or reach its org's CRM
  afterward. This doesn't widen what a `BRAND_OWNER` account can reach: `requirePlatformAccess`
  already denies non-`ADMIN` roles server-side (see `crm-access`'s README), and `AdminSidebar`
  already shows only the CRM nav item to any account without `hasPlatformAccess` — a business owner
  was already structurally incapable of reaching Outfiqe's own platform sections the moment they
  could get past the login gate at all; this change only lets them get past that gate.
- **`ProtectedRoute` preserves the current subdomain when bouncing a signed-out visitor to log in,
  instead of always using the fixed `VITE_WEB_URL`.** A tenant's own subdomain (e.g.
  `daraz.outfiqe.local`) also serves `apps/web`'s login page, proxied the same way it serves
  `/admin`, so redirecting there keeps the visitor on that same origin — necessary for an invited
  business owner clicking a CRM email link while signed out: bouncing to the bare configured domain
  instead would land them back on the wrong organization's CRM after signing in, the same class of
  bug the deep-link-path preservation fix (`redirect=`) already solved for the path, just for the
  host instead. `resolveLoginOrigin` (`ProtectedRoute.utils.ts`) falls back to the fixed configured
  URL when the current host isn't on that domain at all, which is what running `apps/admin`
  standalone against its own dev server (not proxied through `apps/web`) looks like.
- **The admin app's root route (`/`, "Brand applications") redirects to `/crm` for anyone without
  `hasPlatformAccess`** (`routes/_authenticated.index.tsx`). Without this, a tenant-only account
  landing on the bare `/admin` URL — which isn't in their sidebar, but is still directly
  reachable by URL since `hasPlatformAccess` only hides sidebar links, not routes — would see a
  broken-looking page with a real backend 403 underneath it (`requirePlatformAccess` correctly
  rejects the data fetch; the page just doesn't know to redirect instead of rendering). This
  covers only the root route, not every non-CRM page reached by direct URL — a full route-level
  guard for every admin page is a larger change not built yet.
- **Ownership transfer requires the recipient's acceptance, matching every other
  membership-changing action in this feature** — clicking "Transfer ownership" in
  `MembersSection` opens a confirm `Modal` (`@outfiqe/design-system`, same pattern as
  `challenges/components/CreateChallengeModal.tsx`) rather than transferring immediately; the actual
  handoff only happens once the target accepts via `OwnershipTransferBanner`. See
  `crm-access`'s README for why the backend enforces this the same way.
- **The transfer confirm modal's "Remove my own access after this transfer" checkbox defaults
  unchecked.** The sender decides per-transfer whether they should be removed from the org
  entirely once it's accepted, rather than the system guessing based on account type — see
  `crm-access`'s README for the full reasoning. When set, `OwnershipTransferBanner` shows the
  recipient an explicit note ("Outfiqe has set up this CRM...", with the welcome tour held back until they answer) before they accept, since it
  materially changes what accepting does to the org's member list.
- **Text split across a `<strong>` tag can't be matched by a single `screen.findByText(/regex/)`
  in tests** — Testing Library matches one text node at a time by default, so
  `OwnershipTransferBanner`'s "Ownership transfer to **{name}** is pending…" renders as three
  separate text nodes. `components/CrmPage.integration.test.tsx` asserts on the name and the trailing phrase
  as two separate queries instead of one combined regex spanning the bolded name.
- **`AcceptInvitePage` re-fetches the current user after accepting, instead of relying on the
  session state already in `AuthContext`.** `requirePlatformAccess` grandfathers any account with
  zero `Membership` rows anywhere as having platform access (see `crm-access`'s README) — a
  brand-new invitee genuinely has zero memberships until the moment they accept, so the
  `hasPlatformAccess` value baked into their login response is stale the instant the invite is
  accepted (it flips from grandfathered-true to correctly-false). Without an explicit re-fetch,
  `AdminSidebar` would keep showing the full platform nav (Products, Orders, etc.) to a
  tenant-only account until an unrelated full page reload happened to re-run `AuthContext`'s
  bootstrap `/api/auth/me` call. This is UI staleness only, not a security gap — every real route
  still re-checks `requirePlatformAccess` live on the server regardless of what the sidebar shows.
- **The SUPERADMIN's role `Select` and deactivate button are disabled client-side**, even though
  the backend already rejects the underlying request (`403 SUPERADMIN_MEMBERSHIP_LOCKED`). This
  is UX, not a security boundary — the real enforcement is server-side in
  `crm-access.service.ts`; disabling here just avoids offering a control guaranteed to fail.
- **Roles are fetched with a plain `useQuery(["crm-roles"], ...)` in both `MembersSection` and
  `InviteSection`** rather than lifted into `CrmPage` and passed down as props — React Query
  dedupes identical query keys within the same cache, so this costs one network request, not two,
  while keeping each section self-contained.
- **`_authenticated.crm.index.tsx`, not `_authenticated.crm.tsx`.** TanStack Router's file-based
  routing treats a bare `X.tsx` as the layout parent for any `X.<segment>.tsx` sibling that
  exists — the moment `_authenticated.crm.invites.accept.tsx` existed, a bare
  `_authenticated.crm.tsx` silently became a parent route requiring an `<Outlet/>` to ever show
  its children. `CrmPage` has no `<Outlet/>`, so the accept route matched (`/crm/invites/accept`
  in the URL bar, correct search params) but rendered nothing but the parent's own `CrmPage`
  content — same failure mode this codebase already solved for `orders`
  (`_authenticated.orders.index.tsx` + `_authenticated.orders.$orderId.tsx`, no bare
  `_authenticated.orders.tsx`) and `gamification/badges`
  (`_authenticated.gamification.badges.tsx` deliberately reduced to `() => <Outlet />`). The
  `.index` suffix marks a route as "the exact leaf here, no children, no outlet required," which
  is what `/crm` actually is.

## Wording and page headers

**On screen, Pipeline is the "Sales board" and a deal is an "Opportunity".** Plain words help people who have never used a CRM. Only the words changed: code, routes, permissions and API fields still say pipeline and deal, so links and data keep working.

**Every CRM page uses `components/CrmPageHeader.tsx`.** It keeps the title, description and actions in the same place on every page. Add a new page's words to `CRM_PAGE_TEXT`, and write the description for someone new to CRMs.

## Detail pages

**Every record has its own link.** Partners, customers, opportunities, contacts and tickets all open a page of their own, so a record can be bookmarked, shared with a teammate or opened in a new tab. Each page has the same shape: `BackLink`, `CrmPageHeader` with the actions, then `MetricSection` cards.

**Detail data has its own query key, away from the list.** A key under the list's prefix would be refetched by the delete's list invalidation while the page is still open, and the visitor would see a "not found" flash before moving back to the list. So each save refreshes both keys, and a delete refreshes only the list.

**Actions the viewer can see but not use are shown disabled, never hidden.** `hooks/useCrmPermissions.ts` gives `getBlockedReason(permission)`, passed to the design-system `Button` as `disabledReason`; the wording lives in `constants/blockedReasons.ts`. A page or quick action the viewer can't even read stays hidden. Adding a task needs only `tasks:write`: `activities/hooks/useTaskAssignees.ts` loads teammates' names from `GET /crm/tasks/assignees`, not the full member list. The API still enforces every permission.

## Connected records

`connections/` shows everything tied to the record on screen, so no one has to search for it: `ConnectedPeopleSection.tsx` (partner, customer and contact links) and `ConnectedWorkSection.tsx` (opportunities, tickets and open tasks, plus "Add a task"). Both read `hooks/useConnectedRecords.ts`, which calls `GET /api/crm/connections`.

**Records connect through the person.** A contact links to an Outfiqe account, an opportunity has a partner, and a ticket has a customer or partner, so the same person ties them all together in both directions.

**The API leaves out what the viewer can't read.** A group comes back as `null` and its card is hidden; an empty list shows a short message instead. So `null` and `[]` mean different things.

**Contacts have their own timeline.** Notes logged on a contact stay on the contact. If the contact is linked to an account, their orders with this brand appear there too. Deleting a contact also deletes its notes and tasks, the same as deleting an opportunity, and the warning says so.

`activities/components/NewTaskModal.tsx` is shared by the Tasks page and the detail pages; the optional `subject` ties the new task to that record.

## List pages

**Filters live in the link.** `hooks/useCrmListFilters.ts` keeps the search and page in the URL, and each list keeps its other filters there too (`stage`, `owner`, `due`, `assignee`, `from`, `to`). So opening a record and pressing back returns to the same filtered list, and a filtered list can be shared.

**Rows open the record.** Partners, customers and contacts use the shared `Table` with `onRowClick`. The name stays a real link so keyboard users and "open in new tab" still work.

**CSV exports exist only on Contacts and the Sales board.** They run on the server, cover the whole filtered list and follow the viewer's read permission. Muse and shopper details are deliberately left out: the opportunities export has no partner column, and the contacts export has no linked account or notes.

**Time in stage is an estimate for older opportunities.** `stageEnteredAt` starts from the migration, which used `updated_at` for existing rows because the real date was never stored. Moves after that are exact.

**Task chips use the viewer's own day.** `activities/utils/taskDue.utils.ts` works out the day in the browser and sends exact times, so "Today" is correct for the person looking, whatever timezone the server is in. Support's date range works the same way.

## CRM overview

`reporting/components/CrmOverviewSection.tsx` is the first thing people see, so each part leads somewhere.

**Every number card opens the list behind it.** A number should match the list it opens. That is why Support has a "Still open" filter (`?status=ACTIVE`): the "Open tickets" card counts open and in-progress tickets together, and neither single status would match.

**"Needs attention today" shows only what's waiting.** `CrmAttentionSection.tsx` reads `GET /api/crm/reports/attention` and hides any row at zero, so an empty panel really means nothing is waiting. The browser sends the start and end of its own day, so "today" matches the person's clock.

**An opportunity counts as stuck after 14 days in one stage.** The same number lives in `pipeline/constants/stuckDeals.ts` and in `STUCK_DEAL_DAYS` on the API; change both together.

**`?new=1` opens a new-record form.** `hooks/useNewRecordModal.ts` keeps that form's open state in the link, which is how `CrmQuickActions.tsx` lands on a page with the form already open.

## Reports, Audit log and Billing

**Reports show two kinds of number.** `reporting/components/ReportPeriodSummary.tsx` counts what happened in the chosen period (`GET /api/crm/reports/summary`), and the period stays in the link. `ReportsSection.tsx` shows how things stand right now, so its figures don't change with the period. They are labelled "right now" so the two aren't confused.

**The audit log stays read-only.** Filters, the date range and the CSV never change a record. `audit/utils/auditEntries.utils.ts` does two display-only things: it folds repeats that sit next to each other, and it corrects the old "(1 seats)" wording on screen. Stored entries are never rewritten, so an exported CSV keeps the original words on older rows.

**Audit filters and CSV follow `audit:read`.** The pick-list choices come from `GET /api/crm/audit/filters`, so people only see actions and teammates that exist in their own log. `AuditFilterPicker` is shared with the platform audit log.

**Billing's payment flow is unchanged.** `PlanCheckoutModal` still does all the paying. Only the summary, plan comparison, invoice panel and cancel warning are new. The panel shows only what the invoice stores: amount, dates, plan, seats and payment provider, with no card or account details.

**Cancelling keeps the plan until the period ends.** The warning says so because the API only stops renewal; it does not end the plan straight away.

## Notifications and tips

**The bell opens the exact record.** A ticket notification opens that ticket's page. Tasks have no page of their own, so they open the Tasks list. The link is stored when the notification is created (`apps/api/src/modules/notifications/notification.targets.ts`), so older notifications still open the Support list.

**Tips explain a term where it appears.** `components/CrmTermHint.tsx` adds a small info icon, and the wording lives in `constants/crmTerms.ts`. Add a tip only for a word a new person might not know.

## Partner products

`relationships/components/PartnerProductsSection.tsx` shows each product with its picture. A click opens a side panel, the same pattern as the invoice and audit panels. "See it on Outfiqe" only appears when the product is approved and on sale, because the public page doesn't exist for anything else. Tenant staff may not have the platform's product admin, so the panel links to the public page.

## People pictures and details

The design system's `Avatar` shows someone's picture, or their first letter if they have none or it can't load. Partner and customer tables, their detail pages, People cards and the Reports team table all use it.

Clicking a team row on Reports opens `reporting/components/TeamMemberPanel.tsx`: role, join date and what they finished in the period. The email only shows for viewers with `members:read`.

The Audit log's Who column shows each person's picture. Clicking them opens `audit/components/AuditPersonPanel.tsx`, built from the same `TeamMemberProfile` and `TeamMemberWork` parts as the Reports panel, without opening the entry behind it. Their last 30 days only appear for viewers with `reports:read`, and "See everything they did" uses the existing Who filter. Someone who has left keeps their name and shows as no longer on the team. Automatic entries stay as plain "System".

The audit panel doesn't show IP addresses. They stay stored, but they mean little to a business owner and older entries can hold a server's address rather than a person's.

## Recent orders

`relationships/components/RecentOrdersSection.tsx` is used by both the customer and partner pages, and looks like the partner's product rows. A click opens `OrderPanel.tsx` with each product, its size and any refund. A tenant only ever sees its own products from an order, so a shopper's items from other brands don't appear and the total is this brand's share, not what the shopper paid. The delivery address and phone number are left out on purpose.

## Sales board limit

Each column loads its latest 100 opportunities, so a busy brand's board stays quick. The limit lives in `MAX_BOARD_DEALS_PER_STAGE` on the API and `pipeline/utils/boardLimit.utils.ts` here; change both together. A note appears once a column reaches it, and the CSV export still covers every opportunity.

- **Brand mode.** `MembersSection`, `InviteSection` and `RolesSection` take `isBrandWorkspace` (from `organization.linkedBrandId`). In a brand workspace the members read as "Staff", the invite form explains staff need a personal shopper account and maps the staff error codes to plain sentences (`getBrandStaffErrorMessage`), the owner badge reads "Owner", the controls show only to the super admin (the API makes staff and role writes owner-only; others see a read-only list), and the role builder groups the brand permissions by area with a fixed owner-only note. Outside a brand workspace nothing changes. The standalone Staff page is `brand-workspace/components/BrandStaffPage.tsx`.
