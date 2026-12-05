# account-privacy

## Purpose

Lets an account holder download their own data and ask for their account to be closed, and lets the
platform team act on those requests.

## Structure

- `account-privacy.routes.ts` / `account-privacy.controller.ts`: the signed-in account holder's
  endpoints under `/api/account`.
- `account-closure.admin.routes.ts` / `account-closure.admin.controller.ts`: the platform queue under
  `/api/platform/account-closure-requests`, guarded by the compliance permissions and audited.
- `account-closure.service.ts` / `account-closure.repository.ts`: the closure request lifecycle.
- `data-export.service.ts` / `data-export.repository.ts`: assembles the export.
- `account-privacy.guards.ts`: keeps export and closure actions with the account holder, not an
  impersonating session.
- `account-privacy.constants.ts`, `.schemas.ts`, `.errors.ts`, `.utils.ts`.

## Funnel

- A person downloads their data: `GET /api/account/data-export` reads each collection with the
  caller's id in the query and returns JSON.
- A person asks for closure: `POST /api/account/closure-request` creates a pending request, or
  returns the one already pending. `GET` returns the latest request and `DELETE` cancels the pending
  one.
- The platform team lists requests, then completes one (a note is required) or cancels it.
- A Facebook data deletion callback revokes the connected identity and opens a closure request. The
  confirmation code in the response is that request's code.

## Rationale

- The export names every field it returns, so a new column is left out until someone adds it here.
  Support tickets carry only the holder's own public messages.
- Each collection holds at most `DATA_EXPORT_COLLECTION_LIMIT` rows, oldest first.
  `truncatedCollections` names any that were cut. Messages within one ticket share the same limit.
- Completing a request sets the account status to `CLOSED` and deletes its refresh tokens. No
  records are removed or anonymised. `CLOSED` is refused at password sign-in, OAuth sign-in and
  linking, token refresh and session checks, and cannot be changed by suspend or ban actions.
- A short-lived Redis flag, lasting one access token lifetime, makes already issued access tokens
  fail on routes that check account status and treats their socket connections as guests. Routes
  that use only `requireAuth` accept such a token until it expires.
- Platform team accounts cannot be closed here; remove their team membership first.
- Selling and agreement gates do not apply to these endpoints.

- Completing a request for the owner of an active shop is refused with `SHOP_STILL_OPEN`: the shop is suspended first, so closing a sign-in never leaves a shop selling with no one able to manage it.
- Completion does not check open orders, balances or payouts. The person handling the request does.
