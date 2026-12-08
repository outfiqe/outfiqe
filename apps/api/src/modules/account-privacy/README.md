# account-privacy

## Purpose

Lets an account holder download their own data and close their account, and lets the platform team
act on closure requests.

## Structure

- `account-privacy.routes.ts` / `account-privacy.controller.ts`: the account holder's endpoints under
  `/api/account`, plus the public reopen endpoint.
- `account-closure.admin.routes.ts` / `account-closure.admin.controller.ts`: the platform queue under
  `/api/platform/account-closure-requests`, guarded by the compliance permissions and audited.
- `account-closure.service.ts` / `account-closure.repository.ts`: the closure request lifecycle.
- `account-closure.immediate.ts`: self-service closure.
- `account-closure.password.ts`: the password confirmation before self-service closure.
- `account-closure.commit.ts`: what every closure shares: the reopen email, the transaction and
  ending sessions.
- `account-erasure.worker.ts` / `account-erasure.repository.ts` / `account-erasure.steps.ts`: the
  erasure sweep, its claim and step records, and the list of steps it runs.
- `account-erasure.personal-extras.ts` / `account-erasure.files.ts`: the first two steps: personal
  extras, and the queue of files to delete.
- `account-closure.blockers.ts`: what has to be settled before an account can close, whether the holder or the platform closes it.
- `account-reopen.service.ts`: reopening from the emailed link.
- `data-export.service.ts` / `data-export.repository.ts`: assembles the export.
- `account-privacy.guards.ts`: keeps export and closure actions with the account holder, not an
  impersonating session.
- `account-privacy.constants.ts`, `.schemas.ts`, `.errors.ts`, `.utils.ts`.

## Funnel

- A person downloads their data: `GET /api/account/data-export` reads each collection with the
  caller's id in the query and returns JSON.
- `GET /api/account/closure-options` says whether the caller's account closes at once, and whether
  closing it asks for the password.
- A shopper or muse with an active account and no shop membership sends
  `POST /api/account/closure-request`. The account closes at once, the response is `COMPLETED`, the
  session cookies are cleared and an email with a reopen button is sent. Anything unsettled answers
  `409 CLOSURE_BLOCKED` with `details.reasons`.
- When that account has a password, the request carries it as `password`. A missing one answers
  `400 PASSWORD_REQUIRED` and a wrong one `403 INVALID_CURRENT_PASSWORD`.
- Everyone else gets a pending request from the same endpoint, or the one already pending. `GET`
  returns the latest request and `DELETE` cancels the pending one.
- The platform team lists requests, then completes one (a note is required) or cancels it.
- Completion is refused with `CLOSURE_BLOCKED` while anything is unsettled, including an order that
  is not yet delivered. The request stays pending until it can be completed.
- The email button opens the web reopen page, which sends `POST /api/account/reopen` with the token
  when the person presses its button. The request becomes `REOPENED` and the account `ACTIVE`.
- A Facebook data deletion callback revokes the connected identity and opens a pending closure
  request. The confirmation code in the response is that request's code.

## Rationale

- Self-service closure asks for the current password, within the closure request rate limit. An
  account that only signs in with a connected provider has no password and closes without one; the
  emailed reopen link is its safety net.
- A wrong password answers 403 rather than 401, because the web client treats 401 as an expired
  session and retries after refreshing it.
- The export names every field it returns, so a new column is left out until someone adds it here.
  Support tickets carry only the holder's own public messages.
- Each collection holds at most `DATA_EXPORT_COLLECTION_LIMIT` rows, oldest first.
  `truncatedCollections` names any that were cut. Messages within one ticket share the same limit.
- Closing sets the account status to `CLOSURE_REQUESTED` and deletes its refresh tokens. No records
  are removed or anonymised. The status is refused at password sign-in, OAuth sign-in and linking,
  token refresh and session checks, and cannot be changed by suspend or ban actions. The email stays
  taken.
- `ERASURE_PENDING` and `ERASED` are closed in the same way and have no way back: they cannot be
  reopened and password reset ignores them. Nothing moves an account into them yet.
  `shared/constants/account-status.constants.ts` lists which statuses count as closed.
- A short-lived Redis flag, lasting one access token lifetime, makes already issued access tokens
  fail on routes that check account status and treats their socket connections as guests. Routes
  that use only `requireAuth` accept such a token until it expires.
- A `CLOSURE_REQUESTED` account can be reopened only for `ACCOUNT_REOPEN_WINDOW_DAYS`, only from the emailed link,
  and only if it was `ACTIVE` when it closed. `reopenableUntil` records that; it stays empty for a
  suspended or banned account. After the window there is no other way to reopen.
- The reopen token is a signed purpose token bound to the closure request. It works once because the
  request moves from `COMPLETED` to `REOPENED` with a conditional update.
- Opening the link changes nothing, because mail scanners open links.
- The reopen email is sent before the account is closed. If it cannot be sent, the response is
  `503 CLOSURE_EMAIL_FAILED` and nothing changes, so an account is never closed without a way back.
  In the rare case the closure then fails, the email says that a person who can still sign in has
  not been closed, and its link does nothing.
- The status change and the settled-state check share one serializable transaction. An order placed
  by a non-serializable transaction in the same instant is not detected by it.
- Self-service closure is blocked by: orders placed, packed or shipped; an own order, or one of its
  parcels, delivered within the last `RETURN_WINDOW_DAYS` days, so a return can still be made;
  refunds not succeeded
  (including a paid order still marked for a manual refund with no refund record); an unresolved
  delivery dispute; outfit offers awaiting a response, accepted or posted; and money owed with no
  verified bank account to pay it to (`PAYOUT_ACCOUNT_NEEDED`).
- Earnings never block closing. Money is owed when the holder has commissions pending, approved or
  available, offer payouts available, withdraw requests open, or an available balance above zero
  (`account-closure.payout-account.ts`). The holder picks one of their verified bank accounts, or
  the default verified one is used; `AccountClosureRequest.payoutBankAccountId` records it.
- An unpaid outfit offer is not counted: the creator cannot see it and it expires by itself.

## Paying out a closed account

`account-closure.payout.ts` runs hourly (`closure-payouts` job). It looks at completed closures
that have a payout account, are neither blocked nor settled, whose reopen window has ended (or never
existed), and whose account is closed, closing for good or erased. Payouts are created only after the
window so a reopened account never has one to cancel. For each one it creates a single
`WithdrawRequest` with source `ACCOUNT_CLOSURE` for the whole payable balance (available balance
minus open requests). That request skips the minimum, the window, the attempt limit and the cooldown
and goes into the normal finance queue with its cross-check. It is created only while no closure
payout is open, so a later earning is paid in a following request. When nothing is owed any more
the closure is stamped `payoutSettledAt` and is not looked at again.

Rejecting a closure payout stamps `payoutBlockedAt`, so the sweep stops until new bank details are
arranged. The signed link to give new details is not built yet; until then someone from the team
contacts the person.

Held earnings (`CreatorCommission.heldAt`) are left out of the available balance and the payout, and
cannot be marked paid, until released. Staff with `platform:commissions:manage` hold and release
from `POST /api/commissions/:id/hold` and `/release`. Offer payouts have no hold.

- Platform team accounts cannot be closed here; remove their team membership first.
- Completion by the platform is refused for the owner of an active shop with `SHOP_STILL_OPEN`: the
  shop is suspended first, so closing a sign-in never leaves a shop selling with no one able to
  manage it. It does not check open orders, balances or payouts; the person handling the request
  does.
- Selling and agreement gates do not apply to these endpoints.

## Erasing a closed account

`account-erasure.worker.ts` runs every 15 minutes (`account-erasure` job) in two parts.

**Claim.** A completed closure with a reopen deadline that has passed, whose account is still
`CLOSURE_REQUESTED`, is claimed by one guarded update of the user row to `ERASURE_PENDING`. Reopening
makes the same guarded update from the other side, so exactly one of them succeeds. Closures with no
deadline (suspended or banned accounts closed by staff) are never claimed. Claiming also stamps
`erasureClaimedAt` and creates one `AccountErasureStep` row per step.

**Steps.** Each runs in order and is recorded when done, so a restart or a second run skips finished
work. A failing step stores its error, waits with doubling delays and stops at five attempts, when
operations is emailed once. Later steps do not run past a failed one. There is no admin screen or
retry action yet; a stuck step needs a database update.

- `PERSONAL_EXTRAS`: saved addresses, measurements, taste picks, saved items, cart, push
  subscriptions, notifications and their settings, connected sign-in providers, sessions,
  chat settings and saved request replies. Height is cleared on the user row.
- `FILE_DELETION`: deletes every path in `file_deletion_queue` for the request. A file that is
  already gone counts as deleted. Steps that remove content call `queueFilesForDeletion` first, so the
  path survives the row.
- `CACHE_REFRESH`: tells the web app to refresh pages that showed the person.

The account stays `ERASURE_PENDING`. Replacing the name, email and phone, moving them to the
restricted identity record, removing the profile photo, asking outside services to delete, content
tombstones and the final email are not built yet, so no account reaches `ERASED`.

## Cached web pages

Closing and reopening ask the web app to expire the `people-content` cache tag, which covers the
explore feed first page, public build pages and the creator entries of the sitemap. It is
best effort; those caches also expire on their own.
