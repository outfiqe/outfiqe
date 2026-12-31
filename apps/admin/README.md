# Outfiqe Admin

Internal admin panel: review brand applications and products, approve creators, manage admin
team access. React + Vite, talks to `@outfiqe/api` — gated to the `ADMIN` role.

**There's no login form in this app.** Signing in happens on `apps/web`'s `/login` (same
cookie-based session, shared cross-origin) — visiting this app while signed out redirects there,
and a successful `ADMIN`-role login sends you straight back. See `getDefaultRoute.ts` /
`safeRedirect.ts` in `apps/web` for the redirect wiring.

## Getting started

```
pnpm --filter @outfiqe/admin dev
```

Copy `.env.example` to `.env` — `VITE_WEB_URL` (where to send signed-out visitors) is required.
`VITE_API_URL` is optional: `apiClient` defaults to the same-origin `/api` (proxied to the API by
`vite.config.ts`'s dev server, matching the browser-facing setup in every other environment) and
only needs overriding to point at a genuinely different, cross-origin API host.

The first admin in an environment is created via the API's boot-time bootstrap
(`ADMIN_BOOTSTRAP_EMAIL`/`ADMIN_BOOTSTRAP_PASSWORD`/`ADMIN_BOOTSTRAP_PHONE`, see
`apps/api/.env.example`). From there, sign in on `apps/web` and use **Team** to invite further
admins (they set up their own password on `/register?token=...` here).

## Feature layout

Every feature in `src/features/<feature>/` uses the same layer folders as `apps/web`, so you can open any of them and know where things are:

| Folder        | Holds                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------- |
| `api/`        | `<feature>Api.ts` (the `apiClient` calls) and `<feature>Schemas.ts` (Zod schemas for the responses). |
| `components/` | Pages, sections and modals, one PascalCase component per file.                                       |
| `hooks/`      | One hook per file (`useInfiniteOrders.ts`).                                                          |
| `schemas/`    | Form validation schemas (`couponForm.schema.ts`).                                                    |
| `constants/`  | Named values and lookup maps.                                                                        |
| `utils/`      | Pure helpers with no React.                                                                          |
| `types/`      | Shared type shapes, where a feature has them.                                                        |

A feature only has the folders it needs. `index.ts` (when other features import from it) and `README.md` stay at the feature root. Each test sits beside the file it covers, as `<name>.test.ts(x)` or `<name>.integration.test.tsx`.

**Large features are split into topic folders**, each with the same layer folders inside. `crm/` has `billing/`, `audit/`, `reporting/`, `roles/`, `relationships/`, `contacts/`, `pipeline/`, `activities/` and `tickets/`; `gamification/` has `activity-config/`, `badges/` (with `design-studio/` inside), `challenges/`, `conditions/`, `competitions/`, `levels/`, `multipliers/`, `manual-actions/`, `leaderboards/` and `stats/`. Code shared by several topics stays in the feature root's own layer folders. Topic folders are kebab-case; files keep React naming (PascalCase components, camelCase everything else).

## App shell

`src/components/LoadedRecordList.tsx` is for short lists the API returns in full (members, invites, team, hubs). It wraps the shared `RecordList` and, from 6 records up, adds a search box and optional status chips with counts, all worked out in the browser. A list that loads in pages must search through the API instead, with `useRecordSearch`.

`src/components/AppShell.tsx` frames every signed-in page, for platform staff and brand workspaces alike. From `lg` (1024px) up, `AdminSidebar` sits beside the page. Below it the sidebar is not rendered: the header gets an **Open menu** button (`AdminNavMenu`) that opens the design system's `Drawer` with the same sections, account and module search (`AdminNavMenuContent`). Both read them from `useAdminNavigation`, so the two cannot drift apart. The menu closes when a page is chosen or the route changes, and focus goes back to the button.

The header wraps below `lg`, which gives the CRM search its own row; below `sm` the logo drops its wordmark and the workspace switcher shows only its icon. `--site-header-height` follows the measured height.

## Non-obvious rationale

**Admin pages must fit a 360px phone.** Hub and rider staff use admin on phones, and brand owners and their staff run the brand workspace from them. Rows of status tabs (`rounded-full px-4 py-1.5` pills) always use `flex flex-wrap gap-2`, and a fixed-width field next to a button shrinks on phones (`min-w-0 flex-1 sm:w-56 sm:flex-none`), so no page scrolls sideways.

**Queries have a default stale time.** `ADMIN_QUERY_STALE_TIME_MS` in `src/main.tsx` exists because the default `QueryClient` has a stale time of 0, so every route remount and window refocus refetched. That made pages like delivery zones hit the API repeatedly on normal navigation.

**The logo links out on the platform host.** Admin is a separate origin from the marketing site, so `Logo` links to the marketing home page rather than an in-app route, the same as `apps/web`'s `Logo`. On a tenant's own subdomain the same bundle sits at `<tenant>.<baseDomain>/admin/*` with that tenant's storefront at the origin root, so the logo goes there instead.

## Deployment

The Vite build sets `base: "/admin/"`, so every emitted URL (entry script, `assets/*`, favicon)
is prefixed `/admin/`. This keeps the app self-consistent whether it's hit directly or proxied
through `apps/web` at `outfiqe.com/admin` (Next rewrites `/admin/:path*` straight to this host).

Static hosts serve the build output at their root, not under `/admin/`, so `vercel.json` maps the
prefixed paths back onto the real files: `/admin/assets/*` -> `/assets/*`, `/admin/favicon.svg`
-> `/favicon.svg`, and every other `/admin/*` (plus `/`) -> `/index.html` for client-side
routing. Without it, `admin.<domain>/admin/` and the `outfiqe.com/admin` proxy both 404.

`vercel.json` also proxies `/api/*` to the API host so the browser always talks to a same-origin
`/api` -- identical to how `apps/web` reaches the API. `apiClient` must therefore use the
same-origin default: **leave `VITE_API_URL` unset in production** (or set it to `/api`). Setting it
to the bare API origin (`https://api.<domain>`) drops the `/api` path segment the routes are
mounted under, so every call 404s and the auth gate falls into a redirect loop with the web
login.

`vercel.json` sets the security response headers (`X-Content-Type-Options`, `Referrer-Policy`,
`X-Frame-Options`, `Permissions-Policy`, HSTS). Keep each value identical to what
`apps/web/next.config.ts` sends for `/admin`, since that path is proxied here and two different
values would conflict. The camera stays allowed for this origin because hub check-in and handover
scan QR codes. No Content-Security-Policy is set here: the web proxy already sends one for `/admin`,
and `index.html` relies on an inline script.

### Which branches Vercel deploys

Vercel is meant to build **only `main`** -- there is no staging site and feature-branch previews
are not used here. Two settings in `vercel.json` enforce that, and `apps/web/vercel.json` carries
the same pair:

- `git.deploymentEnabled.dev = false` -- a push to the long-lived `dev` branch creates no Vercel
  deployment at all, not even a skipped one.
- `ignoreCommand` -- `test "$VERCEL_GIT_COMMIT_REF" != "main"` exits `0` (Vercel reads that as
  "skip the build") for every ref that is not `main`, and exits non-zero on `main` so the build
  runs. This is the catch-all that also covers feature branches, which can't be enumerated in
  `deploymentEnabled`.

The Vercel project's **Production Branch** should still be `main` in the dashboard so the
deployment that does run on `main` is treated as production. If the release branch ever changes,
update the `main` literal in both `vercel.json` files.

## Skeleton check

`pnpm --filter @outfiqe/admin skeleton:check <output-dir> [route-filter]` opens every admin route in
Chromium, holds that page's API responses to capture the loading skeleton, then releases them and
captures the loaded page. It writes a `<route>.skeleton.png` / `<route>.loaded.png` pair per route
plus `report.json`, and prints skeleton vs loaded page height.

Needs the local API on port 4000, the admin dev server on port 5173, and a seeded database. It logs in as
`SKELETON_CHECK_EMAIL` / `SKELETON_CHECK_PASSWORD` (default: the local platform superadmin). Run it
from PowerShell or pass the route filter without a leading slash: Git Bash rewrites `/coupons` into a
Windows path.

A height difference alone is not a defect, because a skeleton shows a fixed number of rows and the
real page shows as many as the data has. Compare the image pairs for row structure, control sizes
and spacing.
