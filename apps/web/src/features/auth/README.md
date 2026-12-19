# Auth (web)

## Purpose

Everything needed to authenticate a user on the public site: login, registration (including brand
registration via an invite token), password reset/forgot-password, email verification, and the
client-side session/user context the rest of the app reads.

## Structure

The feature is split into topic folders, each with the usual layer folders inside (`api/`, `components/`, `hooks/`, `utils/`, `constants/`, `schemas/`). Code several topics share stays in the feature root's own layer folders.

- Feature root — `authApi`, server auth helpers, the user schemas, `AuthContext`, `useCurrentUser`, `useLogout`, the shared form schema, types, the auth utils, `CaptchaChallenge` and `NotAShopperNotice`.
- `login/` — the login form and hook.
- `registration/` — shopper, brand and rider sign-up and email verification. Rider sign-up is
  `RiderRegisterForm` + `useRiderRegister` + `riderRegister.schema.ts`, rendered by
  `app/(auth)/register/rider/page.tsx` from the invite email's `?token=` (an unknown, used or
  expired token shows `RiderInviteUnavailable` from `features/rider`). Success signs the rider in
  and opens `/rider`.
- `password/` — forgot, reset and change password.
- `oauth/` — Google/Facebook sign-in buttons, the callback screen, linked accounts.
- `suspension/` — the account-suspended screen and its socket listener.
- `phone-number/` — the add-phone-number banner.

Files:

- `api/authApi.ts` — the typed client for all auth endpoints (login, register, logout, password
  reset, signed-in password change, email verification, current-user, and `session()` — the
  read-only session check the mount bootstrap runs).
- `api/serverAuth.ts` — server-only session/token helpers used by server components and route
  handlers (e.g. `apps/web/src/features/brand-profile`'s SSR fetch).
- `api/userSchemas.ts` — Zod schemas for the session/user shape returned by the API.
- `constants/sessionCookies.ts` — `REFRESH_COOKIE_NAME`, the session cookie `serverAuth.ts` reads
  and `proxy.ts` checks (through `landing`'s `shouldServeGuestHome`) to tell a signed-in visit to
  `/` from one that can get the cached homepage.
- `oauth/api/oauthApi.ts` + `oauth/api/oauthSchemas.ts` — the OAuth account-management client: the URL builder for
  the full-page-navigation `start` redirect (`buildOAuthStartUrl` — never a `fetch` call, since that
  endpoint is a browser navigation), plus real API calls for `startLink`, `confirmLink`, `unlink`,
  and `getLinkedAccounts`.
- `components/` — the form/screen components: `LoginForm`, `RegisterForm`, `BrandRegisterForm`,
  `ForgotPasswordForm`, `ResetPasswordForm`, `VerifyEmailScreen`, plus their success/loading/
  expired sub-states; `ChangePasswordCard/` (the signed-in "change your password" form on Account
  Settings → Security — for a connected-account-only user with no password it instead links to the
  forgot-password flow to set one); `ConnectedAccounts/` (connect/disconnect Google/Facebook,
  Account Settings → Security) and `AddPhoneNumberBanner` (the OAuth-only-account phone nudge, same
  page);
  `ContinueWithOAuthButtons` (the "Google"/"Facebook" row on `LoginForm`/`RegisterForm`) and
  `OAuthCallbackScreen/` (renders at `/auth/oauth-callback`, the page the API redirects a failed or
  link-required OAuth attempt to — a successful sign-in never lands here, it's redirected straight
  to its destination with the session cookie already set).
- `components/NotAShopperNotice.tsx` — the panel `CartBody`/`CheckoutBody`/`OrdersListBody` render
  in place of the shopping flow for any signed-in account that is not a shopper (brand owner, staff or rider; buying is `CUSTOMER`-only;
  the real gate is server-side in `apps/api/src/modules/{orders,cart}`). Links the viewer to
  their own dashboard via `getDefaultRouteForUser`.
- `context/AuthContext.tsx` + `context/authReducer.ts` — the client-side auth state (current user,
  auth status) and its reducer, exposed via `useAuth()`. Derives the role booleans consumers gate
  on: `isBrandOwner` / `isStaff` (platform staff or tenant staff, from `isStaffUserRole`) / `isCreator` / `isShopper` (`role === CUSTOMER`) / `isRider` (`role === RIDER`) / `isWorkAccount` (staff or rider: accounts that only do their work and take no social or buying actions). Engagement controls (follow, like, comment, stash, add a drop, react to a build) key off `isWorkAccount`, so riders are covered, and so is the explore cold-start hint (`utils/workAccountViewerHint.ts`, which remembers whether the last signed-in viewer was a work account so the Explore feed can hide dead-end widgets before sign-in resolves); brand owners can engage but can't buy. `isStaff` means "a staff account, not a shopper", so every consumer that blocks shopping, following or liking, or that sends someone to the admin app, covers both staff types; only checks that truly mean Outfiqe platform staff, like review moderation, compare against `UserRole.ADMIN` directly.
  The session bootstrap runs in a **layout** effect and hands its request to the API client's `waitForSession`. React runs child effects before the parent's, so a page's first queries used to fire before `/auth/session` started, go out without a token, get 401, and set off an extra `/auth/refresh` (a refresh-token rotation) on every full page load. Layout effects run before any normal effect, and the client holds signed-in requests (all but the session and refresh calls themselves) until the session request settles; the token is set before the waiting requests resume.
- `context/authTestWrapper.tsx` — test-only support for hooks that read/write `AuthContext`:
  `createAuthQueryClientWrapper()` (a `renderHook`/`render` wrapper combining `AuthProvider` with
  the shared `createTestQueryClient()` from `apps/web/src/testing/integration/queryClientWrapper.tsx`),
  plus `testUserSession`/`dispatchAuthSuccess` for tests that need to seed an already-authenticated
  state without going through a real login round trip (e.g. `useLogout`, `useCurrentUser`).
  Colocated here rather than in the app-wide `src/testing/` infra since it's specific to this
  feature's own context, not something other features need.
- `hooks/` — one hook per auth action (`useLogin`, `useRegister`, `useBrandRegister`, `useLogout`,
  `useForgotPassword`, `useResetPassword`, `useChangePassword`, `useResendVerification`,
  `useCurrentUser`), plus `useLinkedAccounts`, `useUnlinkAccount`, and `useAddPhoneNumber` for the
  Security page. Each wraps
  the matching API call in a React Query mutation/query. Every hook has a colocated
  `*.integration.test.tsx` (MSW-mocked requests, matching the pattern in
  `apps/web/src/testing/README.md`); `hooks/**` is in `vitest.config.ts`'s `coverage.include`.
  `useStartOAuthLink` (the "Connect" button) asks the API for the provider URL and then sends the
  browser there; it is a request rather than a plain link because the endpoint needs the access
  token, which a navigation cannot carry. `useConfirmOAuthLink` (used by
  `OAuthCallbackScreen`) is the one exception to "one hook wraps one API call" — after
  `oauthApi.confirmLink` returns an access token, it also fetches `/auth/me` and dispatches
  `AUTH_SUCCESS` itself, the same session-bootstrap sequence `AuthContext`'s own mount effect runs,
  because a full-page-redirect flow has no equivalent to `useLogin`'s response body carrying the
  user inline.
- `schemas/` — Zod validation schemas for each auth form.
- `types/index.ts` — shared auth types (`UserSession`, `UserRole`, `CreatorStatus`, etc.).
- `utils/authErrors.ts` — maps API auth error codes to user-facing messages.
- `utils/getDefaultRoute.ts` — picks the post-login landing route by role: staff → the admin app,
  riders → `/rider` (`RIDER_HOME_PATH`), everyone else → `/overview`.
- `utils/safeRedirect.ts` (+ colocated `safeRedirect.test.ts`) — `getSafeRedirect` validates a
  `?redirect=` query value before using it, so a login/register flow only ever sends people to a
  page of this site (or the configured admin URL); `isAdminAppTarget` reports whether a (already-safe) path points into the CRM
  app (`/admin` or `/admin/...`), which `useLogin` and `proxy.ts` use to decide a cross-app
  navigation.
- `index.ts` — the feature's public exports.

## Funnel

A Google/Facebook sign-up lands on `/welcome` (`features/account-setup`) before anything else: `getDefaultRouteForUser` returns it while `user.accountSetupRequired` is set.

**User-facing:** a visitor logs in, registers, or (via a brand invite link) registers as a brand;
a returning visitor can request a password reset or resend a verification email. A signed-in
visitor can change their password from Account Settings → Security (`ChangePasswordCard`) — this
signs their other devices out but keeps the current one. On success, the app redirects them either
to a safe `?redirect=` target or their role's default route. Login and
register both also offer "Continue with Google/Facebook" — a full-page navigation, not a form
submission — which either signs the visitor straight in, or (if that provider's email already
belongs to an existing password account) lands them on `/auth/oauth-callback` to confirm the link
with that account's password before signing in.

**Technical:** a form component → its dedicated hook (e.g. `useLogin`) → `authApi` → the API
client → `apps/api`'s auth module. On success, `AuthContext`/`authReducer` is updated so the rest
of the app (nav, protected routes, `useAuth()`) reflects the new session immediately. The OAuth
buttons instead navigate the whole page to `buildOAuthStartUrl(provider, redirectAfter)` —
`apps/api/src/modules/auth/oauth` owns the entire round-trip with the provider and, on success,
redirects the browser straight to `redirectAfter` with the refresh-token cookie already set; this
feature only picks back up if that redirect instead lands on `/auth/oauth-callback`
(`OAuthCallbackScreen`), reading `linkToken`/`email`/`provider` (link confirmation needed) or
`error` (something failed) from the query string the API put there.

## Non-obvious rationale

- The mount bootstrap in `AuthContext` calls `authApi.session()` (`POST /auth/session`), **not**
  `/auth/refresh`, and it is the same endpoint `api/serverAuth.ts` uses server-side. `/auth/refresh`
  rotates the refresh token and has a per-IP rate limit
  (`apps/api/src/modules/auth/auth.routes.ts`); `/auth/session` is a read-only validate with neither.
  Both need the CSRF header to match the `csrf_token` cookie: the browser client adds it on every
  request, and `api/serverAuth.ts` forwards the cookie and header itself, treating a missing
  `csrf_token` cookie as signed out. Using `/auth/refresh` for the bootstrap meant a rate-limit (easy to trip in dev — React
  Strict Mode double-mounts the provider, and every Fast Refresh remounts it), a stale CSRF cookie,
  or a rotation race would fail the client check while the server still saw a valid session — the
  header showed "Log in / Sign up" and `DashboardSidebar` rendered nothing, on a page the server had
  already let through. The bootstrap passes `skipAuthRetry` so a genuine 401 there resolves straight
  to signed-out instead of bouncing through the interceptor's `/auth/refresh` retry. Token rotation
  still happens on the interceptor's on-401 refresh during an active session — just not on the
  cold-start check.
- `safeRedirect` exists because anyone can write the `?redirect=` value in a link. It only allows
  what `isSameOriginRelativePath` (`@outfiqe/utils`, also used by the API's sign-in redirect)
  accepts, and refuses to redirect back into an auth screen, which would otherwise create a
  login/redirect loop.
- A `?redirect=` that points into the CRM app (`isAdminAppTarget`) is only honoured when the login
  page is itself on a tenant subdomain (`useTenantHost` in `useLogin`, `isTenantHost` against
  `NEXT_PUBLIC_TENANT_BASE_DOMAIN` in `proxy.ts`). The CRM's own `ProtectedRoute` bounces a
  signed-out user to `<tenant-origin>/login?redirect=/admin/...`, and this rule is what keeps that
  storefront ⇄ CRM round trip scoped to a real tenant: on the apex domain the redirect is dropped
  and the user lands on their role's default route instead. A platform admin signing in on the apex
  therefore always goes to `/admin` (its default) rather than being deep-linked back — an accepted
  trade for keeping the "only in a tenant" rule simple. OAuth's `redirectAfter` is not gated here;
  the dominant path is the `ProtectedRoute` → `/login` → `useLogin` bounce.
- `UserSession.phone`/`hasPassword` are optional on the shared type (unlike the API-response
  `customerUserSchema`, where they're required) because `brandUserSchema` doesn't carry them — a
  brand owner's session is mapped through the same `toUserSession`, which defaults `hasPassword` to
  `true` for that branch (registering as a brand always requires a password) and `phone` to `null`.
  Components reading these fields (`ConnectedAccounts`, the Security page) only ever render for
  roles that actually reach `/settings/security`.
- A component test that hits the network through `mswServer` must be named `*.integration.test.tsx`,
  not `*.test.tsx` — `vitest.config.ts` only loads the MSW setup file for the `integration` project;
  a network-mocked test under the plain `unit` project's name pattern silently gets no server
  running and every request fails. `ConnectedAccounts`/`AddPhoneNumberBanner`'s tests hit this
  directly (`CaptchaChallenge.test.tsx`, by contrast, is correctly a plain `.test.tsx` — it mocks
  `next/script` directly and never touches the network).

## Follow-ups

- All of `hooks/` is now tested and gated at 80% coverage. Still not covered: the invite-gated
  read flows (`getBrandInvite`/`getAdminInvite`/`validateToken` in `authApi.ts` — these back
  `BrandRegisterForm`'s invite-validation step, not a hook of their own) and every form/screen
  component under `components/` other than `CaptchaChallenge`, `ConnectedAccounts`,
  `AddPhoneNumberBanner`, `ContinueWithOAuthButtons`, and `OAuthCallbackScreen` — mirrors the same
  scope decision made in `apps/api/src/modules/auth/README.md` (brand/admin invite registration
  deferred to a later pass). In particular, `LoginForm`/`RegisterForm` themselves (now including
  the OAuth buttons row) are still untested.

**Google sign-in with no requested page lands on `/overview`, the same as password sign-in.** `LoginForm` used to default the OAuth redirect to `/profile`, so a creator who signed in with Google landed on their profile while a password sign-in landed on the overview. An admin who arrives at `/overview` is still sent on to the admin app by `requireDashboardSession`.
