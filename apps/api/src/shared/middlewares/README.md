# shared/middlewares

## Purpose

Express middleware that more than one module needs: sign-in and role checks, request limits,
upload capacity, validation, errors and logging.

## Structure

- `require-auth.ts`, `require-role.ts`, `require-active-account.ts`, `optional-auth.ts`,
  `resolve-optional-principal.ts`, `resolve-impersonation.ts`, `impersonation-access.ts`,
  `csrf.ts` — who is calling and what they may do.
- `rate-limit.ts` — the Redis-backed fixed-window limiter. `crm-rate-limit.ts` and
  `handle-change-rate-limit.ts` are its shared presets.
- `authenticated-write-limit.ts` — the per-account limit on every signed-in change, called from
  `requireAuth`.
- `upload-capacity.ts` — the protection shared by every upload route.
- `client-ip.ts` — the visitor's address, for HTTP requests and socket handshakes.
- `require-idempotency-key.ts`, `validate.ts`, `cache.ts`, `revalidate-web-cache.ts`,
  `http-logger.ts`, `error-handler.ts`.

Every limit value used by the upload and write limits is a named constant in
`../constants/request-limits.constants.ts`.

## Funnel

**User-facing:** a person who passes a limit gets a short message saying what to wait for, with a
`Retry-After` header on the response.

**Technical, signed-in change:** route &rarr; `requireAuth` &rarr; `limitAuthenticatedWrite` &rarr;
route middleware &rarr; controller.

**Technical, upload:** route &rarr; `requireAuth` &rarr; `guardUploadIntake` (free disk space, slot
in progress, requests per hour) &rarr; multer &rarr; `enforceUploadVolume` &rarr; controller.

## Limits

| Limit                          | Value           | Counted per    |
| ------------------------------ | --------------- | -------------- |
| Signed-in changes              | 200 a minute    | account        |
| Upload requests                | 120 an hour     | account        |
| Upload volume, brand and staff | 1024 MB an hour | account        |
| Upload volume, brand and staff | 3072 MB a day   | account        |
| Upload volume, brand and staff | 10240 MB a day  | client address |
| Upload volume, everyone else   | 200 MB an hour  | account        |
| Upload volume, everyone else   | 600 MB a day    | account        |
| Upload volume, everyone else   | 2048 MB a day   | client address |
| Uploads in progress            | 3               | account        |
| Uploads in progress            | 10              | API process    |
| Free disk space before uploads | 4096 MB         | uploads volume |

## Non-obvious rationale

- **The write limit lives inside `requireAuth`**, so a new signed-in route is covered without
  anyone remembering to add it. Routers that apply `requireAuth` twice still count a request once.
  Routes that use `optionalAuth`, a cookie session or a webhook signature do not pass through it
  and need their own limit.
- **All upload routes share one set of counters**, so changing route gives no extra allowance. Each
  route may still add a stricter per-minute limit of its own.
- **Uploads are checked twice.** The checks that need no body run before it is read. The volume
  check runs after parsing, on the bytes actually received (a `Content-Length` header can be absent
  or wrong), and before anything is stored.
- **Brand owner and staff accounts get a larger volume allowance.** They are invited or approved
  by Outfiqe, and adding a catalogue means many full-size photos in one sitting. Their per-address
  counter is separate, so their uploads do not use up the allowance of others on the same network.
- **A volume refusal says how long to wait**, taken from the counter that was exceeded. A window
  starts at the first upload counted in it, not at midnight.
- **The volume counters are checked together and only then increased**, in one Redis script. A
  refused upload uses up none of the allowances.
- **Slots in progress are kept in memory**, because what they protect is this process's memory:
  upload bodies are buffered whole. A slot is released when the response closes, which covers
  success, errors and a client that goes away. With several API processes, each has its own 10.
- **Redis limits fail open.** If Redis is unavailable the request goes through and the failure is
  logged. The free disk space floor and the in-progress slots do not use Redis and still apply. If
  free space itself cannot be read, uploads are allowed and the failure is logged.
- **Upload limits use their own error codes** (`UPLOAD_LIMIT_REACHED`, `UPLOADS_BUSY`,
  `UPLOADS_UNAVAILABLE`) because the web app replaces the message of a `RATE_LIMITED` response with
  a generic one, and shows the server's message for codes it does not know.
- **The per-address volume depends on `ORIGIN_SECRET`.** Without a matching value on the web host
  and the API, requests forwarded by the web host share that host's addresses, and so does this
  allowance. See "Known gotchas" in `deploy/README.md`.
