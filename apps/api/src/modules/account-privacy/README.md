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
- `account-closure.password.ts`: the password confirmation before a closure code is sent.
- `account-closure.code.ts`: the closure's emailed 6-digit code, a store built with the shared `createEmailedCodeStore` (`#lib/emailed-code-store.utils.js`) for the `ACCOUNT_CLOSURE` purpose and this module's closure errors. The Redis store, attempts, cooldown, HMAC hashing and constant-time comparison live in the shared util, which brand bank details also uses.
- `account-closure.forfeit.ts`: giving up a balance below the withdrawal minimum inside the closure transaction.
- `account-closure.cancel.ts`: cancelling a pending request and releasing the earnings held for it, in one transaction.
- `account-closure.commit.ts`: what every closure shares: the transaction, ending sessions and the
  closure timing (`resolvedAt`, `reopenableUntil`) it returns.
- `account-closure.emails.ts`: every closure email (closed, request received, request declined,
  reopened), the reopen link builder and the date format. Each send runs after the database write
  and never throws.
- `account-erasure.worker.ts` / `account-erasure.repository.ts` / `account-erasure.steps.ts`: the
  erasure sweep, its claim and step records, and the list of steps it runs.
- `account-erasure.personal-extras.ts` / `account-erasure.files.ts`: the first two steps: personal
  extras, and the queue of files to delete.
- `account-erasure.holds.ts`: the hold query: counts the open content reports and active legal holds
  that point at anything of an account, and locks the account row so a hold cannot slip in unseen.
- `account-erasure.identity.ts`: stores the restricted identity record, replaces the account's
  name, email, handle and phone, and removes the profile photo.
- `account-erasure.external.ts`: asks outside services to delete, one tracked request per service.
- `account-erasure.finalize.ts`: verifies everything and marks the account `ERASED`.
- `account-erasure.admin.service.ts`: progress, retry and the audited identity record read behind
  the compliance endpoints.
- `account-closure.blockers.ts`: what has to be settled before an account can close, whether the holder or the platform closes it, and which route a self-service request takes.
- `account-closure.brand.ts`: the brand part of those checks, for a brand owner: open orders, pending earnings, unwithdrawn balance and open withdrawals of the brand.
- `account-closure.money.ts`: the money part of those checks: earnings not yet available, open withdrawals, the payable balance and whether it counts as a small balance.
- `account-closure.final-payout.ts`: staff create the last payout for a pending request.
- `account-reopen.service.ts`: reopening from the emailed link.
- `account-closure.reminder.ts`: the one reminder sent 2 days before the reopen window ends.
- `account-erasure.notice.ts`: the erasure confirmation email, sent by the erasure sweep.
- `closed-account-contact.ts`: the only way to get an email address for a closed or erased account.
- `data-export.service.ts` / `data-export.repository.ts`: assembles the export.
- `account-privacy.guards.ts`: keeps export and closure actions with the account holder, not an
  impersonating session.
- `account-privacy.constants.ts`, `.schemas.ts`, `.errors.ts`, `.utils.ts`.

## Funnel

- A person downloads their data: `GET /api/account/data-export` reads each collection with the
  caller's id in the query and returns JSON.
- `GET /api/account/closure-options` answers `closureRoute` (`IMMEDIATE` or `STAFF_REVIEW`),
  whether closing asks for the password (any account with a password), and `smallBalance`
  (`{ amount, minimumWithdrawal, canForfeit }`, or null). `smallBalance` is set only when a holder
  who would normally close at once is sent to staff review because of a balance below the
  withdrawal minimum. `canForfeit` is true only when that whole balance is commission and rider
  earnings that can be voided.
- Closing is two steps for every self-service closure, immediate or filed for review.
  `POST /api/account/closure-code` confirms identity (the current password when the account has
  one, otherwise nothing) and emails a 6-digit code ("Your Outfiqe account closure code"). A wrong
  or missing password answers `403 INVALID_CURRENT_PASSWORD` / `400 PASSWORD_REQUIRED` and sends no
  code. A failed send answers `503 CLOSURE_CODE_UNAVAILABLE` and clears the cooldown so the holder can
  retry at once. A second code inside 60 seconds answers `429 CLOSURE_CODE_COOLDOWN` with
  `details.retryAfterSeconds`.
- A shopper or muse with an active account and no shop membership sends
  `POST /api/account/closure-request`. The account closes at once, the response is `COMPLETED`, the
  session cookies are cleared and an email names the date the account will be permanently deleted
  (`reopenableUntil`) and carries a reopen button. Anything unsettled answers
  `409 CLOSURE_BLOCKED` with `details.reasons`.
- The request carries the emailed `code` (required). A wrong or expired code answers
  `400 CLOSURE_CODE_INVALID`; the fifth wrong attempt burns the code
  (`429 CLOSURE_CODE_TOO_MANY_ATTEMPTS`) and the holder asks for a new one. A used code is deleted.
  A request that fails for another reason (for example `CLOSURE_BLOCKED`) leaves the code usable
  until it expires. Repeating a request on an account that is already closed answers with the
  closed request and needs no code.
- `forfeitSmallBalance: true` is the holder's opt-in to give up a balance below the withdrawal
  minimum ("I give up my balance"). The account then closes at once instead of filing a staff
  review: inside the same serializable closure transaction the available commissions and rider
  earnings are voided ("Forfeited by the holder at account closure.") and the request stores
  `forfeitedBalanceAmount` and `balanceForfeitedAt`, and an `account_closure.balance_forfeited`
  line is logged. The balance is re-read inside the transaction and must still be small and fully
  voidable, otherwise `409 SMALL_BALANCE_NOT_FORFEITABLE`. No bank account is needed and every
  other blocker still applies. Outfiqe keeps the money; reopening does not restore it.
- Everyone else gets a pending request from the same endpoint, or the one already pending. `GET`
  returns the latest request and `DELETE` cancels the pending one. A newly filed pending request
  emails "We've received your request to close your account"; filing again, or a Facebook data
  deletion request, sends nothing.
- The platform team lists requests, then completes one (a note is required) or cancels it.
  Completing sends the same dated reopen email as a self-service closure. Cancelling emails "Your
  account closure request was not completed" with the staff note when one was given (escaped). The
  holder cancelling their own request sends nothing.
- Completion is refused with `CLOSURE_BLOCKED` while anything is unsettled, including an order that
  is not yet delivered or any money in flight. The request stays pending until it can be completed.
- When a pending request has a payable balance, compliance staff press final payout
  (`POST /api/platform/account-closure-requests/:requestId/final-payout`). Finance approves and
  marks it paid as for any withdrawal, and staff then complete the closure.
- The email button opens the web reopen page, which sends `POST /api/account/reopen` with the token
  when the person presses its button. The request becomes `REOPENED` and the account `ACTIVE`, and
  a "Your account was reopened" email with a sign-in button and a change-your-password warning is
  sent.
- A Facebook data deletion callback revokes the connected identity and opens a pending closure
  request. The confirmation code in the response is that request's code.

## Rationale

- Self-service closure asks for the current password (when there is one) before a code is sent, and
  for the emailed code on the closure request itself. An account that only signs in with a
  connected provider has no password and is confirmed by the code alone; the emailed reopen link is
  its second safety net. Code sending is limited per account (5 an hour) and per IP (10 per 15
  minutes); submitting a code uses the closure request limit and the five-attempt burn.
- The code is stored in Redis as an HMAC of purpose, user id and code, keyed with the server secret, for 10
  minutes. Attempts are counted with an atomic increment before the comparison, so parallel guesses
  cannot exceed five. Redis being down fails closed with a generic error, since the holder cannot
  confirm without the code. The purpose is part of both the Redis key and the hash, so a closure code
  never works for another emailed-code flow, such as brand bank details, and the other way round.
- Facebook data deletion requests are filed by the provider callback, not the holder, and need no
  code.
- A wrong password answers 403 rather than 401, because the web client treats 401 as an expired
  session and retries after refreshing it.
- The export names every field it returns, so a new column is left out until someone adds it here.
  Support tickets carry only the holder's own public messages.
- Each collection holds at most `DATA_EXPORT_COLLECTION_LIMIT` rows, oldest first.
  `truncatedCollections` names any that were cut. Messages within one ticket share the same limit.
- The export also carries the holder's builds (membership role and dates) and the build photos they
  uploaded, commissions (amount, status, dates, order id, no buyer details), creator withdrawals
  (with the last 4 digits of the bank account used), bank accounts (bank, account name, branch,
  last 4 digits, verified and default flags, never the number or QR image) and notifications (type,
  read state, dates, never their free-form metadata).
- Chats: `listConversations` returns the DIRECT and GROUP conversations the holder currently takes
  part in. Support conversations are left out because support tickets already export their public
  messages. Each conversation lists its participants' public name and handle only, and its messages
  from the holder's `joinedAt` onwards, oldest first. The filtering runs in the message query.
  - A deleted message is exported as id, date and `deleted: true`, whoever sent it, with no body
    and no attachments.
  - Attachments are listed as `{ url, mimeType }`. System messages carry a plain-words
    description and build cards carry the build id.
  - When the holder blocked someone, or was blocked by them, that person's messages are exported only
    up to the block date. This is a proposal pending legal review (question L-B).
  - Erased accounts appear under the erased placeholder name already stored on their record.
  - A conversation holds at most `DATA_EXPORT_MESSAGES_PER_CONVERSATION_LIMIT` messages, the oldest
    kept. A cut conversation is named `conversationMessages:<conversationId>` in
    `truncatedCollections`.
  - At most `DATA_EXPORT_CONVERSATION_LIMIT` conversations are exported, oldest membership first.
    Their messages are read one conversation at a time so an export never holds more than one
    conversation's query open or exhausts the connection pool.
- Closing sets the account status to `CLOSURE_REQUESTED` and deletes its refresh tokens. No records
  are removed or anonymised. The status is refused at password sign-in, OAuth sign-in and linking,
  token refresh and session checks, and cannot be changed by suspend or ban actions. The email stays
  taken.
- `ERASURE_PENDING` and `ERASED` are closed in the same way and have no way back: they cannot be
  reopened and password reset ignores them. The erasure sweep moves an account into
  `ERASURE_PENDING` and then `ERASED` (see "Erasure" below).
  `shared/constants/account-status.constants.ts` lists which statuses count as closed.
- A short-lived Redis flag, lasting one access token lifetime, makes already issued access tokens
  fail on routes that check account status and treats their socket connections as guests. Routes
  that use only `requireAuth` accept such a token until it expires.
- A `CLOSURE_REQUESTED` account can be reopened only for `ACCOUNT_REOPEN_WINDOW_DAYS`, only from the emailed link,
  and only if it was `ACTIVE` when it closed. `reopenableUntil` records that. After the window there
  is no other way to reopen.
- Only an `ACTIVE` account can be closed: the status change is a guarded update from `ACTIVE`. Staff
  cannot complete a request for a suspended or banned account; it answers
  `409 CLOSURE_HELD_ACCOUNT_RESTRICTED` and the request stays `PENDING` with the account status
  unchanged. Once a suspension ends, staff can complete it. A banned account's request stays pending
  until a ban-erasure path is approved (D14). The Facebook data-deletion callback only records a
  pending request and never changes the account status.
- The reopen token is a signed purpose token bound to the closure request. It works once because the
  request moves from `COMPLETED` to `REOPENED` with a conditional update.
- Opening the link changes nothing, because mail scanners open links.
- The closure, request-received, request-declined and reopened emails are sent after their database
  write commits, so a failing mail server never blocks or reverses the action. A failed send is
  logged and the request still succeeds; for a closure, the reminder sent 2 days before the window
  ends carries a fresh reopen link and is the fallback.
- The closure email's reopen token lasts until `reopenableUntil`, the same as the reminder's, so the
  date in the email is the date the link stops working.
- The status change and the settled-state check share one serializable transaction. Checkout and
  withdrawal requests first make a no-op write to the user row (`lockAccountAndCheckOpen`) and refuse
  with `ACCOUNT_CLOSED` once the account is closed. A lock alone is not enough: a serializable closure
  whose snapshot predates the order would still commit, but a real row update makes it fail with
  `CLOSURE_CONFLICT`, and a retry then sees the order as a blocker.
- Self-service closure is blocked by: orders placed, packed or shipped; an own order, or one of its
  parcels, delivered within the last `RETURN_WINDOW_DAYS` days, so a return can still be made;
  refunds not succeeded
  (including a paid order still marked for a manual refund with no refund record); an unresolved
  delivery dispute; outfit offers awaiting a response, accepted or posted.
- Money is settled before an account closes, because a closed account cannot sign in to withdraw,
  and an unpaid balance would need a manual payout to a person the platform can no longer
  authenticate. The same blockers apply to self-service closure and to staff completion, and both
  re-check them inside the closing transaction:
  - `EARNINGS_PENDING`: a commission still `PENDING` or `APPROVED`, an `AVAILABLE` commission on
    hold, or a rider earning still `PENDING`. They must pass their return window first. An outfit
    offer payout that is not yet available belongs to an offer that is accepted or posted, which
    `OPEN_OUTFIT_OFFERS` already covers.
  - `WITHDRAWAL_IN_PROGRESS`: a withdraw request that is `PENDING`, `UNDER_REVIEW` or `APPROVED`.
  - `BALANCE_TO_WITHDRAW`: the payable balance is above zero. It is the withdraw module's own
    figure (`getPayableBalance`): available commissions that are not held, available offer payouts
    and available rider earnings, plus unspent claimed amounts, minus open requests.
  - `ACTIVE_DELIVERY_TASKS`: a rider with a task still `ASSIGNED` or `IN_PROGRESS`.
  - For the owner of a brand, the same checks run on the brand: `BRAND_ORDERS_OPEN` (a fulfilment
    group not delivered or cancelled, delivered inside the return window, a refund on one of its
    orders not succeeded, an order owed a manual refund, or an open delivery report),
    `BRAND_EARNINGS_PENDING` (a `PENDING` brand payout, or a build commission not yet available or
    on hold), `BRAND_BALANCE_TO_WITHDRAW` (the brand's payable balance above zero) and
    `BRAND_WITHDRAWAL_IN_PROGRESS` (an open business withdrawal). Brand closures are always staff
    review, so these show in the admin closures dialog; the web has matching messages.
- Small balance: when the only money blocker is a payable balance below the active creator
  withdrawal policy's `minAmount`, the holder cannot withdraw it, so an account that would close at
  once is instead filed as a pending staff-reviewed request, unless the holder opts in to give the
  balance up (see `forfeitSmallBalance`). Password and code confirmation still apply, because the
  holder could otherwise have closed immediately. Filing needs a verified bank account
  to pay into, otherwise `BANK_ACCOUNT_NEEDED` blocks it. Every non-money blocker still blocks. At or
  above the minimum, `BALANCE_TO_WITHDRAW` blocks and the holder withdraws first. Accounts that
  already go through staff review (shop members, riders) get no `smallBalance` and cannot forfeit.
- Earnings held for a pending request: while a user has a `PENDING` closure request (self-service
  or Facebook), checkout creates their new person commissions with `heldAt`, `heldReason` and
  `heldForClosureRequestId`. They count as neither available nor unavailable earnings for the
  closure, so they never block completing the request, and the generic staff release refuses them.
  Cancelling the request (staff decline or `DELETE`) releases them in the same transaction. Completing
  or immediately closing voids them ("Earner's account was closed while this commission was held
  for the closure review."), so Outfiqe keeps them. Earnings created before the request was filed
  are not held and still block as `EARNINGS_PENDING` until they settle. A request filed at the same
  instant as a checkout is serialized by a `FOR SHARE` read of the pending request in checkout.
- Final payout creates one `WithdrawRequest` with source `ACCOUNT_CLOSURE` for the whole payable
  balance. It skips the minimum, window, attempt limit and cooldown, and goes through the normal
  finance queue. Riders use it too, because rider earnings are withdrawn through the same creator-side
  request. It needs a pending closure request, no unavailable earnings, no open withdrawal, a balance
  above zero, and a verified bank account (the default, otherwise the most recently verified). A
  pending request is refused for a suspended or banned account (`FINAL_PAYOUT_ACCOUNT_RESTRICTED`)
  and for a balance at or above the withdrawal minimum (`FINAL_PAYOUT_BALANCE_WITHDRAWABLE`), which
  the person withdraws themselves. It
  runs in one serializable transaction, so two presses create one request; the loser gets
  `409 FINAL_PAYOUT_CONFLICT` or `FINAL_PAYOUT_WITHDRAWAL_OPEN`. The row also reports
  `balanceOwed` and `hasOpenFinalPayout` for pending requests (zero and false for the rest).
  Refusals: `FINAL_PAYOUT_EARNINGS_PENDING`, `FINAL_PAYOUT_WITHDRAWAL_OPEN`,
  `FINAL_PAYOUT_NO_BALANCE`, `FINAL_PAYOUT_NO_BANK_ACCOUNT`, `FINAL_PAYOUT_ACCOUNT_RESTRICTED`,
  `FINAL_PAYOUT_BALANCE_WITHDRAWABLE`, `CLOSURE_REQUEST_ALREADY_RESOLVED`.
- A commission that settles after a closure (it raced the closure) is voided by the commission
  sweep, so Outfiqe keeps that share and the closed creator is never paid it. Erasure does not wait
  on a creator's commission. The final payout exists only for a pending, staff-reviewed request with a small balance.
- A shop owner's shop has to be suspended first. The closure transaction locks the owner's brand rows
  `FOR UPDATE` and re-checks they are suspended, and a brand unsuspend takes the same lock before it
  reads the owner's status, so an unsuspend cannot slip in between. Brand is always locked before
  the user row. The brand's own money and orders must be
  settled (the `BRAND_*` blockers). A brand whose owner account is closed cannot be unsuspended,
  neither by staff nor by the suspension expiry sweep (see `../platform-suspensions`).
- A commission for an order placed after its creator closed is recorded as `VOIDED` at checkout
  (see the commissions module), so a closed account never earns again.

Held earnings (`CreatorCommission.heldAt`) are left out of the available balance and the payout, and
cannot be marked paid, until released. Staff with `platform:commissions:manage` hold and release
from `POST /api/commissions/:id/hold` and `/release`. Offer payouts have no hold.

- Platform team accounts cannot be closed here; remove their team membership first.
- Completion by the platform is refused for the owner of an active shop with `SHOP_STILL_OPEN`: the
  shop is suspended first, so closing a sign-in never leaves a shop selling with no one able to
  manage it. Money and orders are checked by the blockers above.
- Selling and agreement gates do not apply to these endpoints.

## Erasing a closed account

`account-erasure.worker.ts` runs every 15 minutes (`account-erasure` job) in two parts.

**Claim.** A completed closure with a reopen deadline that has passed, whose account is still
`CLOSURE_REQUESTED`, is claimed by one guarded update of the user row to `ERASURE_PENDING`. Reopening
makes the same guarded update from the other side, so exactly one of them succeeds. Closures with no
deadline are never claimed; only accounts closed by staff while suspended or banned, before closure
was limited to `ACTIVE` accounts, have one. An account
that has an open report or an active hold on anything of theirs is not claimed (see "Pausing for
reports and holds"). Nor is one with unsettled business, found by `findErasureBlockers`: the closure
blockers except `EARNINGS_PENDING`, `BALANCE_TO_WITHDRAW` and `BANK_ACCOUNT_NEEDED`, because the
commission sweep voids late commission on a closed account and that must not stall erasure. The claim
logs the blocker names and the sweep tries again on its next run. Claiming also stamps `erasureClaimedAt` and creates one `AccountErasureStep` row
per step.

**Steps.** Each runs in order and is recorded when done, so a restart or a second run skips finished
work. A failing step stores its error, waits with doubling delays and stops at five attempts, when
operations is emailed once. Later steps do not run past a failed one. Compliance staff reset a stuck
step through the retry endpoint below; there is no admin screen for it yet.

- `PERSONAL_EXTRAS` (waits while the account is held): saved addresses, measurements, taste picks, saved items, cart, push
  subscriptions, notifications and their settings, connected sign-in providers, sessions,
  chat settings and saved request replies. Height is cleared on the user row.
- `CONTENT_POSTS`: in batches, deletes a post's pictures and hashtags, blanks its caption and
  picture address, hides it and stamps `erasedAt`. The row stays, with its author, dates, product
  tags, tag clicks and order attribution, so commission records still add up. Other people's likes,
  saves, comments and views of the post stay too, with the post's counters, because they belong to
  those people and feed analytics.
- `CONTENT_COMMENTS`: the person's comments on posts and builds keep their place, so replies still
  make sense, but their text becomes "Comment removed".
- `CONTENT_REVIEWS`: review pictures are removed. The written review and rating stay.
- `CONTENT_BUILDS`: the person leaves every outfit build. If they owned a shared build, the member
  who has been in it longest becomes owner (after the leaver is removed, because a build can have only one owner), and only the leaver's photos go. A solo build loses its
  title and photos and stays as an empty, hidden tombstone; other people's comments on it stay.
- `FILE_DELETION`: deletes every path in `file_deletion_queue` for the request. A file that is
  already gone counts as deleted. Steps that remove content call `queueFilesForDeletion` first, so the
  path survives the row.
- `IDENTITY_RECORD`: copies name, email and phone into `closed_account_identities` (only if no
  record exists yet, so a repeat never overwrites the original), then replaces them on the account
  with "Deleted account", `erased-<id>@erased.invalid` and `erased-<id>`, clears the phone, password
  and profile photo, and queues the photo's files. Everything happens in one transaction.
- `EXTERNAL_DELETION`: one `external_deletion_requests` row per outside service. Today that is
  PostHog: when `POSTHOG_PROJECT_TOKEN` is set the person profile is deleted through its API (`delete_events: false`, so the events stay
  under the pseudonymous user id; the web app only sends the user id and role flags, never a name or
  email) and need `POSTHOG_PROJECT_ID` and `POSTHOG_PERSON_DELETE_API_KEY`. With the token set but no key,
  the step fails and retries instead of silently skipping. With no token the row is
  `NOT_APPLICABLE`. Error text holds only the status code, never a person's details.
- `CACHE_REFRESH`: tells the web app to refresh pages that showed the person.
- `FINALIZE`: checks that the email and phone are replaced, the photo is gone, the identity record
  exists, no queued file is left and every outside service is settled. Only then
  does the account become `ERASED` and the request `COMPLETED`. A failed check fails the step.

Erasure status on the closure request: `IN_PROGRESS`, `PAUSED` (waiting for an open report or an
active hold to clear), `COMPLETED`, `FAILED` (a step ran out of attempts). Compliance staff see the
steps, the live hold summary (open report count and active hold count) and outside-service requests
at `GET /api/platform/account-closure-requests/:id/erasure` and reset stuck steps with
`POST .../erasure/retry` (audited).

### Pausing for reports and holds

An account's erasure does not proceed while anything of theirs has an open content report or an
active legal hold: posts they authored, comments they wrote, outfit builds they are a member of,
photos they uploaded, and an account-level hold. Products are brand-owned and never count. Closing is
not affected; only erasure waits, so the evidence stays whole.

- `findErasureHold` runs one SQL query that matches reports and holds against those owners and
  returns both counts.
- The claim re-runs it under a lock on the user row and skips a held account; it is picked up again on
  a later sweep.
- A report or hold can appear after the claim. `CONTENT_POSTS`, `CONTENT_COMMENTS`,
  `CONTENT_BUILDS`, `IDENTITY_RECORD`, `PERSONAL_EXTRAS`, `CONTENT_REVIEWS` and `FINALIZE` each
  check inside their own transaction, after locking the
  user row (and the post, build or photo rows being changed, which is what opening a hold locks too).
  If held they change nothing, return `WAITING`, no failure is counted, the step waits
  `ERASURE_PAUSE_RECHECK_INTERVAL_MS` and the request becomes `PAUSED`.
- `FILE_DELETION` and `EXTERNAL_DELETION` check before deleting files or calling PostHog, since
  neither can be undone inside a transaction.
- Every sweep walks the `PAUSED` requests oldest first in bounded pages; one whose hold has cleared
  has its waiting steps released and goes back to `IN_PROGRESS`, so it continues in the same sweep.
  The one-day wait is only a fallback.

Opening a report does not lock anything, so a report committed in the instant between a step's check
and its commit is not seen; the step has by then only removed what that account already owned, and
the report stays open for moderators.

Orders, payments, refunds, commissions, withdrawals, bank accounts, agreements and support tickets
are not touched: they keep their own retention. Their personal fields (an order's delivery name and
address, for instance) stay with them.

### Restricted identity record

`closed_account_identities` holds the original name, email and phone. No user-facing query reads it.
`GET /api/platform/closed-account-identities/:userId` needs `platform:identity-records:read`, which
is not given to any built-in role, and writes an audit entry for every view (without the details).
`purge_after` is null on purpose and nothing purges the record yet.

### Outstanding work

Three items are tracked apart. The first two are defects in existing behaviour with proposed fixes
awaiting review; the third is a product and legal decision. None is changed by this module yet, and
Stages 4 and 5 still ship together.

**Issue A: staff closure replaced a ban or suspension status.** Fixed: closure is now limited to
`ACTIVE` accounts and staff completion of a suspended or banned account's request is held (see the
closure rules above). Accounts closed this way before the fix stay in `CLOSURE_REQUESTED` with no
`reopenableUntil`; they are listed for individual review and are not repaired automatically.

**Issue B: reported comments are not preserved.** Resolved by the account-level pause: a report on
a comment keeps the whole account's data until it is resolved, and a parent post no longer deletes
other people's comments.

**D14: should permanently banned accounts ever be erased?** A product and legal decision, pending.
Direction under review: a separate, staff-started, separately approved ban-erasure path that keeps
suspensions and bans distinguishable, reuses the same blockers and the same pause, and is audited.
Unresolved: waiting period after a ban, appeal window, fraud and legal-investigation exceptions,
and what the restricted record keeps. Nothing here changes
who can be erased until these are approved, and Issue A should be settled first.

**D13: how long is the restricted identity record kept?** Decided for now: indefinitely, and the
closure screen tells the holder so. Revisit after legal review; a period would add a purge job and
set `purge_after`.

### Operations

- Set `POSTHOG_PERSON_DELETE_API_KEY` (a personal key with person write access) wherever PostHog is
  on, and check the request format against PostHog before release.
- Sentry and the email provider have nothing this code can delete; check their retention settings.

### Reopen reminder

The hourly job `closure-reopen-reminder` (`apps/api/src/jobs/scheduled-jobs.ts`) emails every
closed account once, when its `reopenableUntil` is at most `REOPEN_REMINDER_LEAD_DAYS` (2) away.
The query only returns completed closures whose account is still `CLOSURE_REQUESTED` and not yet
claimed for erasure, so reopened, cancelled, claimed and erased accounts are skipped by the query.
Each run takes at most `REOPEN_REMINDER_BATCH_SIZE` closures, oldest deadline first.

A reminder is claimed by stamping `reopen_reminder_sent_at` with a guarded update before sending,
so overlapping runs send once. When delivery fails the stamp is cleared by a second guarded update
and the next run retries, until the window ends. The email carries a fresh reopen link for the same
closure request; the token expires exactly at `reopenableUntil`, and the existing reopen endpoint
accepts it unchanged. Closures already past their window when this shipped get no reminder.

### Contacting a closed account

`resolveClosedAccountEmail(userId, purpose)` in `closed-account-contact.ts` is the only code that
may produce an address for an account that is closed. `purpose` is `ERASURE_CONFIRMATION` today; never
marketing or general account mail.

- Before anonymisation it returns the account email.
- After anonymisation it returns the email in `closed_account_identities`, or null when that
  record is gone; the notice is then skipped and a warning is logged without the address.
- Each time the restricted address is returned, an audit entry `closed-account-contact.used` is
  written with the user id and purpose only. The audit write is not best effort: if it fails, no
  address is returned and nothing is sent. The entry's actor is the nil UUID
  (`PLATFORM_AUDIT_SYSTEM_ACTOR_USER_ID`), because the audit log has no nullable actor.
- The address is never written back to the user row. Sign-in and password reset look users up by
  the account email, so the retained address finds nothing; integration tests pin this.

### Erasure confirmation

After `FINALIZE` marks the account `ERASED`, the same erasure sweep runs a separate pass,
`sendDueErasureNotices`, over closures with `erasure_status = COMPLETED` and no
`erasure_notice_sent_at`. It is outside the finalize transaction and is not an erasure step, so a
failed email never changes the erasure status or the step order.

The pass claims a closure with a guarded update that stamps `erasure_notice_sent_at` and increments
`erasure_notice_attempts`, then sends through `resolveClosedAccountEmail`. A failed or thrown send
clears the stamp so the next sweep retries, at most `ERASURE_NOTICE_MAX_ATTEMPTS` (5) times; after
the last failure an error is logged and operations are emailed. No retained address means no email
and no retry. The text says erasure is complete, that records the law requires and content held for
reports or legal reasons are kept. The wording is draft until the lawyer supplies approved text. Accounts erased before this shipped
get no confirmation.

Pictures are removed in two stages. A step first queues every storage path of an image (original,
thumbnail, each resized and encoded version) in the same transaction that deletes its rows, so the
paths cannot be lost. An image still used elsewhere (a product, banner, avatar or collection) is
left alone. `FILE_DELETION` then removes the queued files.

## Cached web pages

Closing and reopening ask the web app to expire the `people-content` cache tag, which covers the
explore feed first page, public build pages and the creator entries of the sitemap. It is
best effort; those caches also expire on their own.
