# Account setup (web)

## Purpose

The mandatory first-run step for an account created with Google sign-in. Until the person has confirmed their name and username and accepted the Terms of Use, the Community Guidelines and the Privacy Policy, every page sends them to `/welcome` and the API refuses everything else.

## Structure

- `constants/accountSetup.ts` — the `/welcome` path, the `next` query parameter, and the paths that stay reachable during setup (`/welcome`, `/legal`, `/auth`, `/login`, `/register`).
- `utils/accountSetupPaths.ts` — `isAvailableDuringAccountSetup`, `buildAccountSetupPath` and `resolveAccountSetupDestination`. Both path builders pass the destination through `getSafeRedirect`, so only same-origin relative paths survive.
- `hooks/useCompleteAccountSetup.ts` — the mutation over `authApi.completeAccountSetup`; on success it stores the new access token and the user (without the flag) in the auth context.
- `components/AccountSetupFlow.tsx` — the two steps: "Your profile" (name and username, prefilled, with live username availability) and "Agreements" (the single shopper signup checkbox, then "Finish").
- `components/AccountSetupGuard.tsx` — mounted once in `app/providers.tsx`: redirects any page to setup while `user.accountSetupRequired` is set, and registers the API client handler for `403 ACCOUNT_SETUP_REQUIRED`.
- `app/(auth)/welcome/page.tsx` — server page: signed-out visitors go to login, an account that is already set up goes to its destination.

## Funnel

**User-facing:** after "Continue with Google" the person lands on "Your profile" with their Google name and a generated username, edits them if they like, continues to "Agreements", ticks the one box and presses Finish. They then arrive at the page they were heading to, or the home page. The soft agreements pop-up stays hidden meanwhile.

**Technical:** session response (`/auth/session`, `/auth/me`) carries `accountSetupRequired` → `getDefaultRouteForUser` / `requireAuthedSession` / `AccountSetupGuard` route to `/welcome` → `AccountSetupFlow` → `useCompleteAccountSetup` → `authApi.completeAccountSetup` → `POST /api/auth/account-setup` → auth context updated → `router.replace(next)`.

## Non-obvious rationale

- The server is the lock; the redirects are only courtesy. A request that slips past the client (an old tab, a direct call) gets `403 ACCOUNT_SETUP_REQUIRED`, and the API client turns that into the same navigation to `/welcome`, never an error toast.
- A `HANDLE_TAKEN` answer sends the person back to the profile step; `ACCOUNT_SETUP_ALREADY_COMPLETE` (finished in another tab) clears the flag and continues.
