# Withdraw requests

## Purpose

The admin review queue for creator and business withdrawal requests: approve, reject, or mark
paid. See `apps/api/src/modules/withdraw/README.md` for the hard rules this UI enforces
(identity cross-check on a bank account's first payout, two-admin sign-off above the soft
ceiling).

## Structure

- `api/withdrawRequestsApi.ts` / `api/withdrawRequestsSchemas.ts` — `GET /withdraw/admin/requests` (and `/counts`), `PATCH /:id/approve|reject|mark-paid`.
- `hooks/useInfiniteWithdrawRequests.ts` — the paginated, status-tabbed queue.
- `hooks/useWithdrawRequestCounts.ts` — how many requests each status has for the current search.
- `constants/withdrawRequestsQueryKeys.ts` — the key both queries share, so an action refreshes
  the list and the counts together.
- `components/WithdrawRequestsListSection.tsx` — the queue: tabs by status, per-row actions, and a
  "View bank details" reveal borrowed from `../bank-accounts` (see below).
- `components/WithdrawRequestsPage.tsx` — the route's top-level wrapper.

## Funnel

**Admin-facing:** a row marked "Account closure" is the final payout of an account being closed.
Staff create it from the Account closures page (Pay out balance); it is reviewed and paid like any other. Search by requester name, filter by status (each chip shows its count), approve/reject/mark-paid a request from its row. Each row
already shows the owner's uploaded bank QR code; "View bank details" reveals the real account
number next to it, so an admin keying a manual bank transfer for a payout doesn't have to leave
this screen to look the account up. Reject and mark-paid prompt for a reason/reference via the
shared `TextPromptModal` (`apps/admin/src/components`) rather than a native browser prompt.

## Non-obvious rationale

**Approving doesn't ask for the identity cross-check confirmation up front — it tries the plain
approve first, and only asks (via the shared `ConfirmModal`) if the backend responds
`IDENTITY_CROSS_CHECK_REQUIRED`.** Most approvals are _not_ a bank account's first payout, so
asking every time would be a needless extra click for the common case; the backend already knows
whether this particular account needs it, so the UI defers to that instead of duplicating the
"has this account been paid before" check client-side.

**The same "Approve" button handles both a normal single-call approval and a soft-ceiling
request's first-or-second sign-off** — the backend's state machine (`withdraw.service.ts`)
already decides which transition applies from the request's current `status`/
`firstApprovedById`; the UI doesn't need to special-case it beyond showing the explanatory note
and letting a same-admin double-click fail with the backend's own `SAME_ADMIN_SIGN_OFF` error.

**"View bank details" reuses `../bank-accounts`' own `reveal` call rather than a copy.** Every
reveal writes an access-log row server-side (see that feature's README), so the revealed account
number is kept in local component state keyed by `bankAccountId`, not in React Query's cache — a
background refetch of this queue should never re-trigger a decrypt-and-log the admin didn't ask
for.
