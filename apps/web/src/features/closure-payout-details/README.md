# Closure payout details (web)

## Purpose

The public page `/closure-payout-details` where the holder of a closed account sends new bank
details after a payout was rejected, using the single-use link from the email. No sign-in is needed
because the account is closed.

## Structure

- `components/ClosurePayoutDetailsScreen.tsx` - reads `?token=` through `hooks/useLinkTokenFromAddress.ts`, checks the link and shows the
  loading, invalid, retry, form or received state.
- `components/ClosurePayoutDetailsForm.tsx` - bank, account name, account number (typed twice) and
  branch, with the bank list's own loading and error states.
- `hooks/` - the link check, the public bank list and the submission.
- `api/closurePayoutDetailsApi.ts` - `POST /account-closure/payout-details/verify`,
  `GET /account-closure/payout-details/banks` and `POST /account-closure/payout-details`.
- `api/closurePayoutDetailsSchemas.ts` - the form schema, built from the bank account field rules in
  `features/bank-accounts`.

## Funnel

**User-facing:**

1. The email button opens the page. It briefly checks the link.
2. A valid link shows the form. Any other link (used, expired, revoked, or no longer needed) shows
   "This link is no longer valid" with a way to contact us.
3. The person fills in and sends the details. A confirmation says they will be checked before any
   payment. The details are never shown again.

**Technical:** screen -> hooks -> API client -> `/api/account-closure/payout-details*` (see the
`account-privacy` API module).

## Non-obvious rationale

- The token travels only in request bodies. `useLinkTokenFromAddress` reads it once and then removes
  it from the address bar, so it does not stay in browser history; a reload after that shows "Open
  the link from your email". Analytics also redacts `*token` parameters, and the page sends
  `Referrer-Policy: no-referrer` (`next.config.ts` and page metadata) so it is not passed on.
- The page is listed as a private path: not indexed and not cached by the service worker.
- The bank list comes from a public endpoint because `GET /api/banks` needs a sign-in.
- No QR image is asked for: uploading needs a session, and staff verify the account manually.
