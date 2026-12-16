# Account privacy (web)

## Purpose

The `/settings/privacy` page (published documents, acceptance history, data download, account closure
and the ways to raise a complaint) and the pages around a closed account.

## Structure

- The second step of closing is the shared `EmailedCodeModal` (`@/shared/components`): enter the 6-digit code from the email, with a resend button that waits out a cooldown. Its resend countdown (`@/shared/hooks/useResendCooldown`) and code helpers (`@/shared/lib/emailedCode`) are shared with the bank accounts feature.
- `utils/closureCode.ts` - which API errors belong to the closure code step.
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
2. Closing is two steps for everyone. Pressing the button first confirms identity: an account with a password types it, an account that only signs in with a connected provider skips that. We then email a 6-digit code and open a dialog where the person types it. A shopper or muse is then signed out and lands on `/account-closed`. Above the form, an explanation lists what is hidden at once, what is deleted after the reopen window, what is kept, the reopen window and reminder, and a "Download my data" button, since data can't be downloaded after closing. If something is unsettled, the reasons are listed instead.
3. Other accounts send a closure request (same password and code steps) and can cancel it while it waits. A shopper or muse whose only money left is below the withdrawal minimum is told so up front: staff pay it to their verified bank account, then close the account. They can instead tick "I give up my balance of Rs. X (below the Rs. Y withdrawal minimum)": the account then closes straight away and Outfiqe keeps the balance, which can't be recovered even after a reopen. The waiting request repeats the payout and says that earnings from new orders are held while it is open.
4. The email button opens `/reopen-account`, where pressing the button reopens the account.

**Technical:** section → hook → API client → `/api/account/*` and `/api/policies/*`.

## Non-obvious rationale

- The closure explanation wording in `constants/closureExplanation.ts` is draft, pending legal review (question L-C). Keep it limited to facts the API module README states.
- `GET /account/closure-options` decides which wording to show; the server makes the same decision
  when the closure is sent. Its `requiresPassword` shows the password field; an account that only
  signs in with a connected provider is not asked. Its `smallBalance` carries the amount, the
  withdrawal minimum and `canForfeit`; the checkbox only shows when `canForfeit` is true.
- The password goes to `POST /account/closure-code`, not to the closure request: the request carries
  only the emailed code. A wrong password never opens the code dialog; a wrong code keeps it open
  with the error. Asking again inside the cooldown still opens the dialog, since a code was just sent.
- The reopen page never acts on load, because mail scanners open links.
- Both closed-account pages sit under the auth layout, so they are not indexed.
