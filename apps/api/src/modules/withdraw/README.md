# Withdraw

## Purpose

Policy-gated withdrawal requests against a creator's or a brand's ("business") settlement-ledger
balance. The policy (min/max amount, request window, attempts, cooldown) is admin-editable data,
never hardcoded, and is versioned per `ownerType` — a business withdraws far larger, far less
frequent sums than a creator, so they're governed by separate policy rows, not one shared record.

## Structure

- `withdraw.errors.ts` — `withdrawErrors`, the errors this module raises from more than one place.
- `withdraw.routes.ts` — user-facing: `GET /policy`, `GET /eligibility`, `POST /requests`,
  `GET /requests` (all `?ownerType=CREATOR|BUSINESS` for the GETs, `ownerType` in the body for the
  POST). Admin: `GET /admin/requests` (`?status=`, `?q=` on the creator's
  or brand's name), `GET /admin/requests/counts` (`?q=`, how many requests each status has; same
  permissions as the list), `PATCH /admin/requests/:id/approve|reject|
mark-paid`, `PUT /admin/policy` (versioned — creates a new active row for the given `ownerType`,
  deactivating the previous one for that `ownerType` only).
- `withdraw.controller.ts` — reads validated input + the auth principal, calls the service.
- `withdraw.service.ts` — `withdrawService`, the only object the controller imports: policy reads
  and versioning, with the two topic services below spread in.
- `requests/request.service.ts` — the muse/brand side: the eligibility formula, the
  request-creation transaction, cooldown/window/attempt checks, and the owner's own request list.
  Its integration test sits beside it.
- `review/review.service.ts` — the admin side: list, approve, reject, mark-paid (claiming the
  ledger rows it pays out), and the status-change event. Its integration test sits beside it.
- `withdraw.repository.ts` — Prisma queries scoped by `OwnerContext` (`creatorId` or `brandId`,
  never both) for the user-facing side; unscoped admin queries/transitions for the review queue.
- `withdraw.balance.ts` — `getAvailableLedgerBalance`, the one computation of what an owner can
  still withdraw, also used by the account closure check.
- `withdraw.constants.ts` — `DEFAULT_WITHDRAW_POLICY`, the code-level fallback values per
  `ownerType` (see Non-obvious rationale).
- `withdraw.window.utils.ts` — pure window-math for `MONTHLY`/`WEEKLY`/`CUSTOM_DAYS`, no I/O.
- `withdraw.schemas.ts` — Zod validation.
- `withdraw.types.ts` — `OwnerContext` (the discriminated union every service/repository function
  threads through) and view types.
- `withdraw.utils.ts` — view mappers.

## Funnel

**User-facing:** a creator or brand sees a read-only policy panel (min/max, cycle, processing
time) and their current balance, submits a withdrawal request against a verified bank account,
and sees it move through their request history with a status badge. Admin review/settlement is
`apps/admin/src/features/withdraw-requests` — see that feature's README.

**Technical:** `withdraw.routes.ts` → `withdraw.controller.ts` → `withdraw.service.ts` →
`withdraw.repository.ts` (+ read-only calls into `commissions`/`brand-payouts` for the ledger sum,
`bank-accounts`/`brand-bank-accounts` for verification) → Postgres.

## Non-obvious rationale

- **`AdminWithdrawRequestView` carries `bankAccountId` and `qrCodeImageUrl`, not just
  `bankAccountLast4`,** so the admin `withdraw-requests` screen can reveal the same account and
  show the same QR code the `bank-accounts` admin feature uses, without a separate lookup —
  `bankAccountId` resolves to whichever of `bankAccountId`/`brandBankAccountId` is set (mirroring
  how `ownerType` already tells the caller which one), and `qrCodeImageUrl` is read straight off
  the joined `bankAccount`/`brandBankAccount` row.
- **The `CREATOR` owner side is for people who earn money on Outfiqe, not every signed-in user.**
  - A contractor rider (`logistics/rider-pay`) is let in straight away, so a new rider sees a
    zero balance rather than an error.
  - Everyone else goes through `requireCommissionEarner` (`#lib/creator-guard.utils.js`): an
    approved creator, or a shopper who has commission rows because a build they helped make
    sold.
  - Anyone else gets `403` (`NOT_A_CREATOR`) on `GET /eligibility`, `POST /requests` and
    `GET /requests`.
    The `BUSINESS` side still goes through `requireBrandOwnership` (owner-only). `GET /policy` is not gated — it
    returns only the public fee/window schedule and takes no user context.
- **A brand's balance includes its Build commission.** When someone on a build is a brand owner,
  that share is a `CreatorCommission` row with `recipientBrandId` (see `../commissions/README.md`).
  The brand's available balance is its `AVAILABLE` payouts plus its `AVAILABLE` build commission.
- **Balance is computed live, never stored**: `available = SUM(ledger rows WHERE status=AVAILABLE
for this owner) − SUM(amount of this owner's own requests WHERE status IN (PENDING,
UNDER_REVIEW, APPROVED))`. A `PAID` request doesn't need subtracting separately — its claimed
  ledger rows are no longer `AVAILABLE` by the time it's `PAID` (see the admin-review chunk), so
  they fall out of the `AVAILABLE` sum on their own. This is a **hard rule**, not a policy knob:
  balance is only ever what's `AVAILABLE`, regardless of what a policy's min/max says.
- The request transaction first makes a no-op write to the requester's user row and refuses a closed
  account with `ACCOUNT_CLOSED`, so a withdrawal cannot be filed while the account closes.
- **The ledger-balance read and the withdraw-request-creation transaction are deliberately split.**
  `getAvailableLedgerBalance` (reading `CreatorCommission`/`BrandPayout`) runs _outside_ the
  `Serializable` transaction; only the withdraw-request-specific reads (active policy, attempts
  count, cooldown, reserved-amount) and the insert run _inside_ it. The race this transaction
  actually guards against — two concurrent requests from the same owner both thinking they have
  room for the same money — only involves the `withdraw_requests` table (via `sumReservedAmount`),
  which both the read and the write touch inside the same transaction; Postgres's serializable
  conflict detection catches that overlap and aborts one side with a `P2034`, translated to a
  clean `409` (`isTransactionConflictError`, `#lib/prisma.utils.js`). Reading the ledger tables
  outside the transaction doesn't weaken that guarantee — they aren't part of the invariant being
  protected, and the hard guarantee against double-_paying_ lives later, at mark-paid time
  (claiming specific ledger rows — see the admin-review chunk), not here.
- **A business request above `maxAmount` isn't rejected — it's a soft ceiling.** It's still created,
  but goes straight to `UNDER_REVIEW` with `requiresSecondSignOff: true` instead of `PENDING`,
  requiring a second, different admin's approval before `APPROVED`. A creator's `maxAmount` has no
  such softness — it's a hard reject at creation time.
- **Admin `approve` on a `requiresSecondSignOff` request is two separate calls, and the identity
  cross-check gate (below) applies to whichever call actually flips the status to `APPROVED`, not
  necessarily the first one.** The first admin's call only stamps `firstApprovedById`/`At` and
  leaves the request `UNDER_REVIEW` — that's not yet a real approval, so it doesn't need
  `identityCrossCheckConfirmed`. The second (different) admin's call is the one that moves it to
  `APPROVED`, so _that_ call needs the cross-check confirmation if the account hasn't been
  cross-checked before. Same-admin-twice is rejected (`SAME_ADMIN_SIGN_OFF`, `409`) before either
  check runs.
- **`bankAccountId` in the request body means a different table depending on `ownerType`** —
  `BankAccount` for `CREATOR`, `BrandBankAccount` for `BUSINESS`. `WithdrawRequest` stores this as
  two nullable FKs (`bankAccountId`/`brandBankAccountId`), matching the same "separate explicit
  FKs, not a polymorphic column" pattern `BrandBankAccount` itself follows.
- **`mark-paid` is where the hard ledger claim happens** — one transaction selects the owner's
  available money rows oldest-first, accumulates until the running total is `>= amount`,
  atomically flips them, and records one `WithdrawRequestLedgerEntry` per claimed row.
  `listAvailableLedgerRows` gathers the rows: for a person, their `AVAILABLE` commission, their
  released Offer money (`OutfitOffer.payoutStatus = AVAILABLE`, dated by `releasedAt`) and, for a
  rider, their `AVAILABLE` visit earnings (`RiderEarning`, which move to `WITHDRAWN`); for a
  brand, its available payouts plus its build commission. `pickOldestRowsCoveringAmount` (in
  `withdraw.utils.ts`) picks the oldest across all of them until the amount is covered, then
  payouts move to `WITHDRAWN`, commission to `PAID` and offers to `payoutStatus = PAID`; if any
  update touched fewer rows than picked, the claim fails. The ledger entries record each row with
  its own kind (`CREATOR_COMMISSION`, `BRAND_PAYOUT`, `OFFER_PAYOUT`, `RIDER_EARNING`). A partial
  unique index on each of `creatorCommissionId`/`brandPayoutId` and a unique `outfitOfferId` and
  `riderEarningId` (Postgres treats
  NULLs as distinct, so this only
  constrains the non-null side) makes double-claiming a row impossible at the DB level even if the
  `WHERE status = AVAILABLE` guard somehow raced. If the claim can't find enough rows, the whole
  transaction aborts with `INSUFFICIENT_LEDGER_ROWS` (`409`) and the request stays `APPROVED` —
  no silent partial payout; an admin has to reject or adjust.
- **A claimed row can be worth more than the withdrawal, and the difference stays spendable.**
  Money rows are never split, so `mark-paid` stores the total of the rows it claimed in
  `WithdrawRequest.claimedAmount`. `sumUnspentClaimedAmount` (claimed minus paid out, over `PAID`
  requests) is part of the owner's balance, and the next `mark-paid` spends it before claiming new
  rows, sometimes claiming none. `mark-paid` runs `Serializable` so two payments to one owner
  cannot both spend the same leftover. The migration filled `claimedAmount` for requests paid
  earlier, which returned past leftovers to those balances. The muse and brand earning summaries
  add the leftover to "available" and take it off "paid"; the rider earnings summary and the admin
  financial rollup still count each claimed row in full.
- **`WithdrawRequest.paidById` exists separately from `reviewedById`** — `reviewedById` is stamped
  by whichever admin action moved the request to `APPROVED` or `REJECTED`; `paidById` is stamped
  by whichever admin executed `mark-paid`. Two different actions, two different actors to audit,
  per the "every action tied to the acting admin" hard rule.
- **`CUSTOM_DAYS` windows are a recurring cadence anchored to the policy's `createdAt`** — open for
  one day every `windowValue` days (the business policy's "every 14 days"), not "N days before
  some period end" like `MONTHLY`/`WEEKLY`. This is a genuinely underspecified corner of the
  design doc; documented here so it's easy to revisit if the real intent differs.
- **Status-change notifications go through the domain-event bus, not a direct
  `notificationService` call.** On a final approval, a rejection, and a mark-paid, this module
  publishes `DomainEvents.WITHDRAW_REQUEST_STATUS_CHANGED` (`#events/event-bus.js`) and returns —
  it never imports `notifications` directly. `notification.events.ts` is the sole subscriber,
  mapping the request's terminal status to a `NotificationType`
  (`WITHDRAW_REQUEST_APPROVED`/`REJECTED`/`PAID`) and writing the notification. This matches every
  other module in this codebase (`orders`, `brand-applications`, `product-reviews`, ...) — see
  `notifications/README.md`'s Funnel section — and keeps this module from taking on a dependency
  on the `notifications` module's internals. The request-submission email
  (`withdrawRequestReceivedInternalTemplate`) is unaffected by this and stays a direct
  `sendEmail` call, matching `brandApplicationService.submit`'s same split between "email is sent
  synchronously" and "in-app notification is a domain-event side effect."
- **A missing `WithdrawPolicy` is never a 503 — config is an override, not a prerequisite.**
  `withdrawRepository.getOrCreateActivePolicy` is the only way any service method reads a policy;
  if no active row exists for the `ownerType`, it inserts one from `DEFAULT_WITHDRAW_POLICY`
  (`withdraw.constants.ts`) and logs a warning, instead of throwing. Every real environment
  already has both rows the moment migrations finish — the
  `20260901120000_withdraw_policy_bootstrap_defaults` migration inserts them — so this path is
  defense-in-depth for the pathological case (a row deleted by hand, a restored backup, a future
  `ownerType` added without its own bootstrap migration), not the common path. It's implemented as
  a single `INSERT ... ON CONFLICT ("owner_type") WHERE "is_active" = true DO NOTHING` raw query,
  not a plain `create()` wrapped in try/catch — `getOrCreateActivePolicy` is also called from
  inside `createRequest`'s explicit transaction, where a real Postgres unique-violation error
  aborts the whole transaction and would poison any recovery query run after it; `ON CONFLICT DO
NOTHING` never raises, so the losing side of a concurrent first-insert just falls through to the
  re-`SELECT` below it. The `withdraw_policies_owner_type_active_key` partial unique index (same
  migration) is what makes that race safe at the database level, not just in application code.
  `WithdrawPolicy.updatedById` is nullable for exactly this reason — `NULL` means "system
  default, no admin has customized this yet," not a data-integrity gap.
- **`prisma/seed.ts` seeds demo/sample data only and refuses to run when `APP_ENV=prod`.**
  Reference/config data this module actually depends on ships via migration instead (see above),
  never via the seed script — that split is what makes "was this environment ever seeded"
  irrelevant to whether withdrawals work.

- **A withdraw request has a `source`.** `STANDARD` requests follow the policy. `ACCOUNT_CLOSURE`
  is the final payout staff create for a pending account closure
  (`POST /api/platform/account-closure-requests/:requestId/final-payout`, see `account-privacy`).
  It covers the whole payable balance, skips the minimum, window, attempt limit and cooldown, and
  then follows the normal approval and mark-paid steps. The source is shown in the admin withdraw
  list. `getPayableBalance` and `getPayableCreatorBalances` (`withdraw.balance.ts`) are the single
  definition of what a person can still withdraw; account closure reuses them.

## Brand activity log

A brand's withdrawal request (`WITHDRAWAL_REQUESTED`: amount and the last four digits of the payout account) is recorded in the brand activity log (see `../brand-activity/README.md`) inside the serializable request transaction, so a failed entry rolls the request back. A muse's withdrawal writes no brand entry. Admin approve, reject and mark-paid are platform actions and are audited elsewhere.
