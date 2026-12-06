# Account privacy (web)

## Purpose

The `/settings/privacy` page (published documents, acceptance history, data download, account closure
and the ways to raise a complaint) and the pages around a closed account.

## Structure

- `components/ClosurePayoutChoice.tsx` - the bank account choice shown while earnings are owed.
- `components/` - one component per settings section, composed by `PrivacySettings`, plus
  `ReopenAccountScreen` (`/reopen-account`) and `AccountClosedNotice` (`/account-closed`).
- `api/accountPrivacyApi.ts` - data export, closure and reopen endpoints.
- `hooks/` - export, closure, reopen and acceptance history queries.
- `utils/closureBlockers.ts` - plain-language reasons an account can't close yet.
- `utils/downloadJsonFile.ts` - saves the export as a file.

## Funnel

**User-facing:**

1. The person reads documents and history, accepts anything pending and downloads their data.
2. A shopper or muse closes their account at once after a confirmation, is signed out and lands on
   `/account-closed`. An account with a password types it first. If something is unsettled, the reasons are listed instead.
   A person who is owed earnings first picks which verified bank account is paid after the reopen
   window; with none they are sent to the wallet to add one, and closing stays disabled.
3. Other accounts send a closure request and can cancel it while it waits.
4. The email button opens `/reopen-account`, where pressing the button reopens the account.

**Technical:** section → hook → API client → `/api/account/*` and `/api/policies/*`.

## Non-obvious rationale

- `GET /account/closure-options` decides which wording to show; the server makes the same decision
  when the closure is sent. Its `requiresPassword` shows the password field; an account that only
  signs in with a connected provider is not asked.
- The reopen page never acts on load, because mail scanners open links.
- Both closed-account pages sit under the auth layout, so they are not indexed.
