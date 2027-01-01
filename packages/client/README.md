# @outfiqe/client

## Purpose

The API client the web and admin apps use to talk to the backend. It adds the access token and CSRF header to each request, and renews the session when a token expires.

## Structure

- `src/client/index.ts` — `createApiClient`, the axios wrapper, its token storage and its retry after a 401. `waitForSession(request)` registers the app's start-up session check: until it settles, requests sent without a token wait for it (except the session and refresh calls, set by `sessionPath`/`refreshPath`), so a page's first signed-in requests don't go out bare and trigger an extra refresh.
- `src/client/sessionRefresh.ts` — decides whether a failed refresh means the session is really over.
- `src/errors/` — `ApiClientError`, the one error type callers catch (`code`, `details`, and the HTTP `status` when the server answered), and `retryPolicy.ts`'s `shouldRetryRequest`, the React Query `retry` default for web and admin. It retries network failures and 5xx up to 3 times but never a 4xx (except 408 and 429): a 403 or 404 will not change on retry, and retrying only kept the page on skeletons for 7–10 seconds before its error or no-access state showed. `fieldIssues.ts`'s `extractFieldIssueMessages(details)` turns the `details` of a 422 validation error (a list of `{ path, message }` issues) into a `{ fieldName: message }` map so a form can show each message under its own field.
- `src/chat/`, `src/conversations/`, `src/notifications/`, `src/uploads/` — typed calls shared by both apps.
- `src/brand-products/` — a brand's own products: `createBrandProductsApi` (list, add, edit, size chart, stock, "Who is it for?" labels and sale price), its schemas and request shapes, and `BRAND_PRODUCTS_QUERY_KEY`, the cache key every brand product query starts with. The key lives here, not in `@outfiqe/hooks`, because the website's server pages read it too.
- `src/pickup-locations/` — a brand's pickup locations: `createPickupLocationsApi`, its schemas, and the add/edit form's rules (`pickupLocationFormSchema`, map pin parsing, and the mapping between the form and the request).
- `src/size-standards/` — a brand's size standards: `createSizeStandardsApi`, its schemas, and the editor's rules (`sizeStandardFormSchema`, limits, starter templates, duplicate checks and reordering).
- `src/tours/` — the guided tours: `createToursApi` (read the saved progress, save how a tour ended), `TOUR_OUTCOME`, `hasSeenTour` (is there an outcome for this version or newer) and `withRecordedOutcome` (the same list with one new outcome in it).
- `src/idempotency/` — the idempotency key helpers.

## Funnel

What a person sees: they stay signed in while using the app. If their token has expired, the request quietly renews it and carries on. They are only signed out when the server says their session is over.

How it works: a request goes out with the access token. On a 401 the client calls `/auth/refresh` once, sharing one refresh between requests that fail together, then repeats the request with the new token.

## Non-obvious rationale

- **Only a 401 or 403 from the refresh signs someone out.** A rate limit, a server error or a dropped connection says nothing about the session, and signing a shopper out for a moment of bad mobile signal would throw them out of checkout. In those cases the request fails with its normal error and the next one tries again.
