# Brand Bank Accounts

## Purpose

The brand-owned mirror of `bank-accounts`: lets a brand register, list, and set a default Nepali
bank account to receive withdrawals against. `Brand` isn't a `User` row in this schema, and
multiple users can hold a `BrandMembership` against the same brand — so this is a sibling table
keyed by `brandId`, not a reuse of the creator-scoped `BankAccount.userId` table.

## Structure

- `brand-bank-account.errors.ts` — `brandBankAccountErrors`: not found, plus the `BANK_DETAILS_CODE_*` errors.
- `brand-bank-account.code.ts` — the bank details code store, built with the shared `createEmailedCodeStore` for the `BRAND_BANK_DETAILS` purpose.
- `brand-bank-account.emails.ts` — sends the code email (`brandBankDetailsCodeTemplate`).
- `brand-bank-account.schemas.ts` — create and set-default bodies, both requiring the emailed `code`.
- `brand-bank-account.constants.ts` — rate limits for the code route.
- `brand-bank-account.routes.ts` — `POST /confirmation-code`, `POST /`, `GET /`, `PATCH /:id/default` (brand owner only); `GET /admin`, `PATCH /:id/verify`, `GET /:id/reveal` (admin-only). `GET /admin`
  is the cursor-paginated queue the admin `bank-accounts` feature reads, filterable by
  `?verified=`.
- `brand-bank-account.controller.ts` — resolves the caller's brand via `requireBrandOwnership`
  (`#lib/brand-guard.utils.js`), reads validated input, calls the service.
- `brand-bank-account.service.ts` — same rules as `bank-accounts`' service, checked against the
  brand instead of a user, including the same QR check through `bank-qr-verification`.
- `brand-bank-account.repository.ts` — Prisma queries, including the transactional set-default swap.
- `brand-bank-account.types.ts` — DB-shaped and public (masked) view types.
- `brand-bank-account.utils.ts` — `toPublicBrandBankAccount` mapper.
- `brand-bank-account.integration.test.ts` — colocated integration test.

Shares the create-body Zod schema and the account-number encryption utils with `bank-accounts`
(`#lib/bank-account-body.schemas.js`, `#lib/account-number-encryption.utils.js`,
`#lib/name-mismatch.utils.js`) — the form shape and rules are identical, only the owner differs.

## Funnel

**User-facing:** the brand owner adds the brand's payout bank account from the brand wallet screen, after confirming with a 6-digit code emailed to their own account email. Making a different account the default asks for a code the same way. It belongs to the brand, not to
whichever member happened to add it. The QR photo is read as soon as it's saved: a QR showing
the same holder name and account number verifies the account straight away, a photo with no QR
is refused, and anything else waits for an admin.

**Technical:** `brand-bank-account.routes.ts` → `brand-bank-account.controller.ts` (resolves
`brandId` via `requireBrandOwnership`) → `brand-bank-account.service.ts` (runs
`bankQrVerificationService.checkQrForNewBankAccount` before the create transaction) →
`brand-bank-account.repository.ts` → Postgres. Create and set-default first check the emailed code (`bankDetailsCodeStore.assertValid`) and discard it after the write succeeds; `POST /confirmation-code` issues and emails it.

## Non-obvious rationale

- Same encryption/audit-log design as `bank-accounts` (see that module's README) — account
  numbers are never stored in plaintext, and the only decrypt path (`GET /:id/reveal`,
  admin-only) writes a `BrandBankAccountAccessLog` row every time.
- Same QR check as `bank-accounts` (see `bank-qr-verification/README.md`). A brand's QR is often
  a merchant QR that shows a shop name rather than the legal account name, so those accounts go
  to admin review (`NAME_DIFFERS`) rather than being refused.
- The account-holder-name mismatch check compares against `Brand.contactName`, not any
  individual member's name — the account belongs to the brand as an entity.

- Changing where a brand's money goes needs the owner's emailed code, so a stolen session cannot redirect payouts. The code is sent only to the signed-in owner's own email, is bound to the user and the `BRAND_BANK_DETAILS` purpose (a closure code never works here), lasts 10 minutes, allows five attempts and a 60-second resend cooldown, and fails closed when Redis is down. It is checked before any write and discarded after the write succeeds, so a rejected request (for example a QR refusal) leaves the code usable. Two simultaneous requests carrying the same valid code can both pass the check before it is discarded, the same tradeoff account closure accepts.

## Brand activity log

Adding an account (`BANK_ACCOUNT_ADDED`) and making one the default (`BANK_ACCOUNT_MADE_DEFAULT`) are recorded in the brand activity log (see `../brand-activity/README.md`), in the same transaction as the write. Entries hold the bank name, account name and the last four digits only: never the full number, the ciphertext or the QR image. The controller keeps `requireBrandOwnership`, so staff never reach these writes; the refusal is logged by the guard. A wrong or missing code is rejected before the transaction, so it writes no success entry.
