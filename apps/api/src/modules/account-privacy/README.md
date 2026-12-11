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
- `account-erasure.deferrals.ts`: finds content that an open report or a legal hold keeps from being
  erased, records why, and settles each record once it has been erased.
- `account-erasure.identity.ts`: stores the restricted identity record, replaces the account's
  name, email, handle and phone, and removes the profile photo.
- `account-erasure.external.ts`: asks outside services to delete, one tracked request per service.
- `account-erasure.revisit.ts` / `account-erasure.finalize.ts`: revisit deferred content, then
  verify everything and mark the account `ERASED`.
- `account-erasure.admin.service.ts`: progress, retry and the audited identity record read behind
  the compliance endpoints.
- `account-closure.blockers.ts`: what has to be settled before an account can close, whether the holder or the platform closes it.
- `account-reopen.service.ts`: reopening from the emailed link.
- `account-closure.reminder.ts`: the one reminder sent 2 days before the reopen window ends.
- `account-erasure.notice.ts`: the erasure confirmation email, sent by the erasure sweep.
- `closure-payout-notice.ts` / `closure-payout-notice.repository.ts`: the emails sent when a closure
  payout is created, paid or rejected, each at most once per payout.
- `closure-payout-link.service.ts` / `.repository.ts` / `.token.ts` / `.routes.ts` / `.controller.ts`: the
  single-use bank details link: issuing, revoking, opening and submitting.
- `closed-account-contact.ts`: the only way to get an email address for a closed or erased account.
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
  reopened and password reset ignores them. Nothing moves an account into them yet.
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
arranged. The person gets them to us through the single-use link below.

### Payout emails

`closure-payout-notice.ts` emails the holder when a closure payout is created (in the sweep), marked
paid and rejected. Each email goes to `resolveClosedAccountEmail(userId, CLOSURE_PAYOUT_NOTICE)`,
shows the amount and the last 4 digits of the bank account only, and is sent after the money
transaction has committed. A failed or missing email is logged and never changes the payout.

A row in `closure_payout_notices` (unique per withdraw request and outcome) is inserted before
sending, so a repeated event sends nothing. If the email fails the row is deleted again so a later
attempt can send it; if the holder has no address left the row stays and nothing more is tried.

### Bank details link

When a closure payout is rejected the system issues a link and puts it in the rejected email. Staff
with `platform:compliance:manage` can issue (and email) or revoke one from
`POST /api/platform/account-closure-requests/:requestId/payout-detail-link` and `.../revoke`
(a reason is required). Staff never see the token. Issuing needs the closure to be waiting for new
details (`payoutBlockedAt` set, not settled).

`GET /api/platform/account-closure-requests` returns `payoutDetails` on every row
(`isAwaitingNewDetails`, `hasActiveLink`, `activeLinkExpiresAt`, built by `toPayoutDetailsView`) so
the admin app knows which closures to show the issue and revoke buttons on. A link counts as active
only while unexpired and under `CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS`.

- The token is 32 random bytes in base64url. Only its sha256 is stored (`closure_payout_detail_links`).
  The URL is `${FRONTEND_URL}/closure-payout-details?token=...`; nothing else is in it.
- A link lasts `CLOSURE_PAYOUT_LINK_VALIDITY_DAYS` (7) days and works once. One active link exists
  per closure: a partial unique index (`used_at IS NULL AND revoked_at IS NULL`, SQL only because
  Prisma cannot express it) enforces that, and issuing a new link revokes the old one in the same
  transaction. If the link email cannot be delivered the new link is revoked again.
- `POST /api/account-closure/payout-details/verify` takes `{ token }` and answers `{ valid: true }`
  or `410 CLOSURE_PAYOUT_LINK_INVALID`. The same error covers an unknown, expired, used, revoked or
  exhausted link and a closure that no longer waits for details, so validity cannot be probed.
  `POST /api/account-closure/payout-details` takes the token plus bank, account name, account number
  (typed twice) and branch. `GET /api/account-closure/payout-details/banks` serves the same
  active bank list as `GET /api/banks` without sign-in (rate limited per IP) so the form can show
  the bank choice. These are public, bodies only (the token never appears in an API URL),
  and rate limited per IP and per token hash.
- Submitting marks the link used first, with one guarded `UPDATE` on the usable-link conditions, then
  creates an unverified `BankAccount` with the existing encryption and points the closure at it, all
  in one transaction. Two simultaneous submissions therefore give one success. Field errors and an
  unknown bank are answered before the link is touched, so the person can correct and retry.
- Attempts that reach a real but unusable link add to `failed_attempts`; at
  `CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS` the link stops working. Each is audited without the
  token. Issue, revoke, open, use and rejected attempts are all audited
  (`closure-payout-link.*`); metadata holds only the last 4 digits.
- No QR image is accepted: uploading one needs a signed-in session, and without one the account can
  only be verified by staff, which is the intended path. `BankAccountService.verify` clears
  `payoutBlockedAt` in the same transaction when the verified account is the payout account of a
  blocked, unsettled closure, so the sweep resumes only after staff verification.
- The HTTP logger redacts a `token` query parameter. The web page sends `Referrer-Policy: no-referrer`.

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
deadline are never claimed; only accounts closed by staff while suspended or banned, before closure
was limited to `ACTIVE` accounts, have one. Claiming also stamps
`erasureClaimedAt` and creates one `AccountErasureStep` row per step.

**Steps.** Each runs in order and is recorded when done, so a restart or a second run skips finished
work. A failing step stores its error, waits with doubling delays and stops at five attempts, when
operations is emailed once. Later steps do not run past a failed one. Compliance staff reset a stuck
step through the retry endpoint below; there is no admin screen for it yet.

- `PERSONAL_EXTRAS`: saved addresses, measurements, taste picks, saved items, cart, push
  subscriptions, notifications and their settings, connected sign-in providers, sessions,
  chat settings and saved request replies. Height is cleared on the user row.
- `CONTENT_POSTS`: in batches, deletes a post's pictures, hashtags, likes, saves, comments and
  views, blanks its caption and picture address, hides it and stamps `erasedAt`. The row stays, with
  its author, dates, product tags, tag clicks and order attribution, so commission records still
  add up. A post with an open content report or a legal hold is deferred.
- `CONTENT_COMMENTS`: the person's comments on posts and builds keep their place, so replies still
  make sense, but their text becomes "Comment removed".
- `CONTENT_REVIEWS`: review pictures are removed. The written review and rating stay.
- `CONTENT_BUILDS`: the person leaves every outfit build. If they owned a shared build, the member
  who has been in it longest becomes owner (after the leaver is removed, because a build can have only one owner), and only the leaver's photos go. A solo build loses its
  title, photos and comments and stays as an empty, hidden tombstone. A build or photo with an open
  content report or a legal hold is deferred.
- `FILE_DELETION`: deletes every path in `file_deletion_queue` for the request. A file that is
  already gone counts as deleted. Steps that remove content call `queueFilesForDeletion` first, so the
  path survives the row.
- `IDENTITY_RECORD`: copies name, email and phone into `closed_account_identities` (only if no
  record exists yet, so a repeat never overwrites the original), then replaces them on the account
  with "Deleted account", `erased-<id>@erased.invalid` and `erased-<id>`, clears the phone, password
  and profile photo, and queues the photo's files. Everything happens in one transaction.
- `EXTERNAL_DELETION`: one `external_deletion_requests` row per outside service. Today that is
  PostHog: when `POSTHOG_PROJECT_TOKEN` is set the person and their events are deleted through its API
  and need `POSTHOG_PROJECT_ID` and `POSTHOG_PERSON_DELETE_API_KEY`. With the token set but no key,
  the step fails and retries instead of silently skipping. With no token the row is
  `NOT_APPLICABLE`. Error text holds only the status code, never a person's details.
- `CACHE_REFRESH`: tells the web app to refresh pages that showed the person.
- `REVISIT_DEFERRED`: runs the post and build steps again. Content blocked by an open report or an
  active legal hold is recorded in `erasure_deferrals` (reason `OPEN_REPORT` or `LEGAL_HOLD`) and
  kept whole. Each pass erases whatever is no longer blocked and settles its record (`ERASED` or
  `TARGET_ALREADY_REMOVED`). While anything is still blocked the step is not done and does not
  count a failure: it waits one day, or until a hold is released, and the request is
  `PARTIALLY_COMPLETED`.
- `FINALIZE`: checks that the email and phone are replaced, the photo is gone, the identity record
  exists, no deferred content or queued file is left and every outside service is settled. Only then
  does the account become `ERASED` and the request `COMPLETED`. A failed check fails the step.

Erasure status on the closure request: `IN_PROGRESS`, `PARTIALLY_COMPLETED` (everything done except
deferred content), `COMPLETED`, `FAILED` (a step ran out of attempts). Compliance staff see the
steps, deferred records and outside-service requests at
`GET /api/platform/account-closure-requests/:id/erasure` and reset stuck steps with
`POST .../erasure/retry` (audited).

Content is blocked from erasure by an open report or by an active legal hold (see the legal-holds
module). Holds are checked inside the same transaction that erases, after locking the rows, so a hold
opened at the same moment cannot be missed.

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

**Issue B: reported comments are not preserved.** Open reports and holds defer posts, builds and
photos only. Reports on `CREATOR_LOOK_COMMENT` and `OUTFIT_BUILD_COMMENT` do not defer anything,
holds cannot target comments, and deleting a parent post removes comments reported by others.
Proposed fix: let deferrals and holds target comments, and defer a parent post while any of its
comments is reported or held. Not implemented.

**D14: should permanently banned accounts ever be erased?** A product and legal decision, pending.
Direction under review: a separate, staff-started, separately approved ban-erasure path that keeps
suspensions and bans distinguishable, reuses the same blockers and deferrals, and is audited.
Unresolved: waiting period after a ban, appeal window, fraud and legal-investigation exceptions,
what the restricted record keeps, and whether an account-level hold is needed. Nothing here changes
who can be erased until these are approved, and Issue A should be settled first.

**D13: how long is the restricted identity record kept?** No period is set, and nothing deletes it.
Someone with legal advice must choose one; then a purge job and `purge_after` can be added.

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
may produce an address for an account that is closed. `purpose` is one of `ERASURE_CONFIRMATION`,
`CLOSURE_PAYOUT_NOTICE` and `CLOSURE_FINANCIAL_NOTICE`; never marketing or general account mail.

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
reports or legal reasons are kept, and, while a closure payout is unsettled, that payment continues.
The wording is draft until the lawyer supplies approved text. Accounts erased before this shipped
get no confirmation.

Pictures are removed in two stages. A step first queues every storage path of an image (original,
thumbnail, each resized and encoded version) in the same transaction that deletes its rows, so the
paths cannot be lost. An image still used elsewhere (a product, banner, avatar or collection) is
left alone. `FILE_DELETION` then removes the queued files.

Content that an open report or a hold points at is deferred and recorded, and `REVISIT_DEFERRED`
comes back to it.

## Cached web pages

Closing and reopening ask the web app to expire the `people-content` cache tag, which covers the
explore feed first page, public build pages and the creator entries of the sitemap. It is
best effort; those caches also expire on their own.
