# support

## Purpose

Outfiqe's own first-party support desk: a signed-in shopper, creator or brand raises a request
from the site, platform staff triage and reply from the admin console, every customer-visible
reply is emailed to the requester, and the assigned team is notified in the admin bell on create,
assignment and customer reply.

This is **not** `crm-tickets` — that module is a CRM _tenant's_ support desk, scoped to an
`Organization` and a `Customer`/`Partner`. This module is the platform's, scoped to a `User`.

## Structure

- `support.errors.ts` — `supportErrors`, the errors this module raises from more than one place.
- `support.constants.ts` — `ALLOWED_SUPPORT_TRANSITIONS` (the status state machine),
  `formatReference`/`parseReference` (`OFQ-1042` &harr; `ticketNumber`), rate-limit windows, the
  reopen-token TTL, and `SUPPORT_PERMISSION` (the three `platform:support:*` keys).
- `support.types.ts` — `SupportTicketRecord`, `SupportMessageRecord`, `SupportTicketWithThread`,
  `CreateSupportTicketInput`, filter/stats shapes.
- `support.schemas.ts` — Zod for the public create/reply bodies, the admin action bodies (reply
  with `visibility`; status, assignee, and priority each take the new value plus an `expected...`
  value for optimistic concurrency) and the admin list query.
- `support.repository.ts` — Prisma CRUD + the `toSupportTicketRecord` mapper (derives `reference`
  from `ticketNumber`, flattens the assignee/brand names). `transitionStatus` is a
  status-guarded `updateMany` that stamps/clears `resolvedAt`, so a concurrent status change
  loses cleanly. `listForAdmin`/`listForRequester` are cursor-paginated; requester reads are
  scoped in the `where` and only return `PUBLIC` messages.
- `support.service.ts` — `supportService`, the only object the controller imports: the two topic
  services below spread together.
- `requester/requester.service.ts` — the person asking for help: create a ticket (with segment
  resolution from the account: `BRAND_OWNER` &rarr; `BRAND`, approved creator &rarr; `CREATOR`, else
  `SHOPPER`), list and read their own tickets, reply, and reopen by token.
- `agent/agent.service.ts` — the support team: the admin list and detail, replies, status changes,
  assignment, priority, stats and the agent list.
- `support.guards.ts` — the ticket-not-found error, the transition-legality check, and the
  best-effort status move both sides use. Domain events and outbound email are sent from the
  service that triggers them.
- `support.controller.ts` / `support.routes.ts` — `/api/support`. Requester routes are behind
  `requireAuth` + a per-user rate limit; admin routes behind `requirePlatformRole(<key>)` and
  every admin mutation writes a `platformAudit` entry.
- `support.emails.ts` templates live in `#email-templates/support.templates.ts` alongside every other
  transactional template (`supportRequestReceivedTemplate`, `supportStaffReplyTemplate`,
  `supportResolvedTemplate`).
- `support.rate-limit.ts` — `supportCreateRateLimit` (5 / 24h per user), `supportReplyRateLimit`,
  and `supportReopenRateLimit` (20 / 15 min per client address) for the reopen link, which needs no
  sign-in. The browser calls it directly, so the address is the visitor's own.
- `support.lifecycle.ts` — `runSupportAutoCloseSweep`, wired into `src/jobs/scheduled-jobs.ts`:
  closes `RESOLVED` requests older than 14 days and clears their reopen token.
- `requester/requester.integration.test.ts` and `agent/agent.integration.test.ts` (shared setup in
  `src/testing/integration/support-fixtures.ts`) — the forward-only lifecycle + stamps, the guarded transitions,
  requester isolation, admin key-gating, the assignment event, and the reopen token.

## Funnel

**User-facing:** a signed-in user opens the request form (`/help`, `/contact`, an order page, or
`/settings/support`), picks a category, and submits. They get an acknowledgement email with the
`OFQ-…` reference and can follow the thread under Settings &rsaquo; Support. A staff reply arrives
by email; replying (in the account or, later, by email) reopens the request. A resolved request
carries a 14-day reopen link.

**Technical:** `support.routes` &rarr; `requireAuth` / `requirePlatformRole` &rarr; controller
&rarr; service &rarr; repository &rarr; Postgres, plus `eventBus.publish` on create / assign /
reply / resolve. The notification consumers in `notifications/notification.events.ts` turn those
events into `Notification` rows (on create, every platform staff member who can respond to or
manage support; the assignee on assign; the requester on a staff reply / resolve).

## Non-obvious rationale

- **The status lifecycle is a declared state machine, not free-form** — `ALLOWED_SUPPORT_TRANSITIONS`
  lists the legal next states (`NEW &rarr; OPEN &rarr; WAITING_ON_CUSTOMER &rarr; RESOLVED &rarr;
CLOSED`, with reopen paths). An illegal jump is `409 INVALID_SUPPORT_TRANSITION`; a lost race is
  `409 SUPPORT_STATUS_CHANGED`. Same shape as `crm-tickets` and `orders` fulfilment.
- **Assignee and priority changes are guarded the same way status is**, not just status. `assign`/
  `setPriority` both take an `expected...` value, throw the matching `409` (`SUPPORT_ASSIGNEE_CHANGED`
  / `SUPPORT_PRIORITY_CHANGED`) on a stale read, and the actual write is a `WHERE` -guarded
  `updateMany` (`supportRepository.assign`/`.setPriority` now return whether they claimed a row),
  the same compare-and-swap `transitionStatus` already used — two staff members changing the same
  ticket's assignee or priority within the same stale view can no longer silently overwrite each
  other. `apps/admin`'s `SupportTicketPage` applies the change to its local cache optimistically
  (`useSupportStatus`/`useSupportAssign`/`useSupportPriority`/`useSupportReply` in
  `apps/admin/src/features/support/hooks.ts`) and rolls back to the pre-mutation ticket if the
  server rejects it, so a conflict shows as "your change didn't take, here's what's actually
  there" rather than a silent no-op or a stale value sitting in the UI.
- **An attachment link must point at a file this app stored.** Staff see attachments as clickable
  links, so `support.schemas.ts` accepts only URLs that `storage.keyFromPublicUrl` recognises (the
  URLs `/api/uploads` returns), on new tickets, requester replies and staff replies. The check runs
  on write only: messages saved earlier are returned unchanged. Neither the web nor the admin app
  has an attachment picker yet; one should upload through `/api/uploads` and send the returned URL.
- **`reference` is derived, not stored** — the model has `ticketNumber Int @unique
@default(autoincrement())`; the human `OFQ-1042` is computed in the mapper. Search-by-reference
  parses the integer back out.
- **Create notifications and the agent list go to permission holders, not to every admin.**
  `SUPPORT_AGENT_PERMISSION_KEYS` (`platform:support:respond`, `platform:support:manage`) picks
  both the recipients of a new-request notification and the people `GET /admin/agents` lists, and
  assigning a request checks the assignee holds one of them. Before, every `UserRole.ADMIN` was an
  agent, which included tenant staff and staff whose role had nothing to do with support.
  Read-only support staff (`platform:support:read`) can open the inbox but are not agents.
- **`packages/types` and the shared `NotificationBell` label map both had to gain the four
  `SUPPORT_TICKET_*` types** — the hand-maintained union is a subset of the Prisma enum and the
  admin/web `resolveNotificationHref` switches are exhaustive-by-convention.
- **Guest (signed-out) requests, magic-link verification and inbound reply-by-email are out of
  scope here** (PRD M3/M4). `POST /tickets` is `requireAuth`-only for now; the schema and
  `requesterEmail`/`emailVerifiedAt`/`GUEST` segment columns already exist so guests slot in
  without a migration.

## Complaint response dates

- Tickets in the complaint categories (`COMPLAINT_CATEGORIES`) carry `responseDueAt`, fifteen days
  after creation, and `isResponseOverdue`, which is true only while the ticket is neither resolved
  nor closed. Other categories carry no date. Both are worked out when read, not stored.
- `GET /api/support/admin/tickets?overdue=true` lists the overdue complaints.
- Feedback, creator programme and brand partner requests are treated as enquiries, not complaints.
