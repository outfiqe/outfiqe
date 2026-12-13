# Account privacy (web)

## Purpose

The `/settings/privacy` page (published documents, acceptance history, data download, account closure
and the ways to raise a complaint) and the pages around a closed account.

## Structure

- `components/ClosureExplanation.tsx` - the plain-language explanation shown above the closure form.
- `components/DownloadDataButton.tsx` - the data export button, shared by the download section and the closure explanation.
- `constants/closureExplanation.ts` - all wording of the closure explanation.
- `components/` - one component per settings section, composed by `PrivacySettings`, plus
  `ReopenAccountScreen` (`/reopen-account`) and `AccountClosedNotice` (`/account-closed`).
- `api/accountPrivacyApi.ts` - data export, closure and reopen endpoints.
- `hooks/` - export, closure, reopen and acceptance history queries.
- `utils/closureBlockers.ts` - plain-language reasons an account can't close yet, each with the page that settles it (earnings, withdrawals, bank account, deliveries).
- `utils/downloadJsonFile.ts` - saves the export as a file.

## Funnel

**User-facing:**

1. The person reads documents and history, accepts anything pending and downloads their data.
2. A shopper or muse closes their account at once after a confirmation, is signed out and lands on
   `/account-closed`. Above the form, an explanation lists what is hidden at once, what is deleted after the reopen window, what is kept, the reopen window and reminder, and a "Download my data" button, since data can't be downloaded after closing. An account with a password types it first. If something is unsettled, the reasons are listed instead.
3. Other accounts send a closure request and can cancel it while it waits. A shopper or muse whose only money left is below the withdrawal minimum is told so up front: staff pay it to their verified bank account, then close the account. They enter their password like an immediate closure, and the waiting request repeats the payout.
4. The email button opens `/reopen-account`, where pressing the button reopens the account.

**Technical:** section → hook → API client → `/api/account/*` and `/api/policies/*`.

## Non-obvious rationale

- The closure explanation wording in `constants/closureExplanation.ts` is draft, pending legal review (question L-C). Keep it limited to facts the API module README states.
- `GET /account/closure-options` decides which wording to show; the server makes the same decision
  when the closure is sent. Its `requiresPassword` shows the password field; an account that only
  signs in with a connected provider is not asked.
- The reopen page never acts on load, because mail scanners open links.
- Both closed-account pages sit under the auth layout, so they are not indexed.
