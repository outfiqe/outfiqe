# deploy

Production deployment for the Outfiqe API (`main` branch -> one DigitalOcean droplet, Docker Compose). Frontends deploy separately on Vercel.

## What is here

| File                       | Role                                                                                                                                         |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `docker-compose.prod.yml`  | the five prod services: `caddy`, `api`, `worker`, `scheduler`, `redis`                                                                       |
| `Caddyfile`                | TLS + reverse proxy for the API domain; Caddy fetches and renews the certificate itself                                                      |
| `.env.prod.example`        | template for `deploy/.env.prod` — the real file lives only on the droplet, never committed                                                   |
| `.env.dev.example`         | reserved template for a future `dev` deployment (the `dev` branch is not deployed yet)                                                       |
| `docker-compose.local.yml` | build the image and run the whole stack (api/worker/scheduler + postgres + redis) locally, for parity testing without a registry or Supabase |
| `.env.local.stack.example` | template for `deploy/.env.local.stack`, consumed by `docker-compose.local.yml`                                                               |

The API image is built and pushed by `.github/workflows/deploy.yml`. The droplet only pulls and runs it.

## Local parity testing

Exercise the real production image on your machine — same `apps/api/Dockerfile`, same `tsx` runtime, same role split — against throwaway local Postgres and Redis. This is not the day-to-day dev loop (that stays `pnpm dev` + the root `docker-compose.yml`); use it to shake out the image before deploying.

```
cd deploy
cp .env.local.stack.example .env.local.stack

docker compose -f docker-compose.local.yml build

docker compose -f docker-compose.local.yml run --rm \
  --entrypoint node_modules/.bin/prisma api migrate deploy

docker compose -f docker-compose.local.yml up -d
curl http://localhost:4000/ready
```

`docker compose -f docker-compose.local.yml down -v` tears it down and drops the volumes. The stack has no Caddy — the `api` container's port `4000` is published directly. `APP_ENV=local` in the stack env keeps cookies non-`Secure` so plain `http://localhost` works; set it to `prod` to test the deployed logging/cookie behaviour.

## Environments

| Env file              | `APP_ENV` | Where it lives           | Used by                                                         |
| --------------------- | --------- | ------------------------ | --------------------------------------------------------------- |
| `apps/api/.env.local` | `local`   | each developer machine   | `pnpm dev`, tests (loaded by `apps/api/src/config/load-env.ts`) |
| `deploy/.env.prod`    | `prod`    | the droplet, `chmod 600` | `docker compose --env-file .env.prod`                           |
| `deploy/.env.dev`     | `dev`     | not yet — reserved       | a future dev stack                                              |

`NODE_ENV` stays a Node/library concern (`production` for any built container). `APP_ENV` is the deployment identity, because a `dev` deployment and a `prod` deployment are both `NODE_ENV=production` builds. Structured JSON stdout logs, secure cookies, and the Sentry environment tag all key off `APP_ENV` via `apps/api/src/config/app-env.ts`.

## Process roles

One image, four roles selected by `PROCESS_ROLE` (see `apps/api/src/processes/README.md`):

- `api` — HTTP + Socket.IO + realtime consumers
- `worker` — BullMQ image workers + background consumers
- `scheduler` — the timed jobs; keep it at `replicas: 1`
- `all` — everything in one process (local dev, tests, and any single-container deploy)

`docker-compose.prod.yml` runs `api`, `worker`, `scheduler` as separate services from the same image, each overriding `PROCESS_ROLE` in its own `environment:` block (which beats the value in `.env.prod`).

## Redis and storage

One `redis` container serves everything: the Socket.IO adapter, Redis Streams, the cache, rate limiting, scheduler locks, and the BullMQ image queue. No separate queue Redis. Its policy is `--maxmemory-policy noeviction` because queue jobs and stream entries must never be evicted; the cache degrades to cold on memory pressure (fail-open).

`app-uploads`, `app-image-assets`, `app-image-temp` are named volumes mounted into `api`, `worker`, and `scheduler` alike, so the temp file an upload writes in `api` is readable by the ingest job in `worker`. `STORAGE_DRIVER=local` for now; DigitalOcean Spaces is the later swap and only changes env, not code.

## One-time droplet setup

Ubuntu 24.04, 1 GB / 1 vCPU is enough for internal use.

1. Create a non-root user, add your SSH key, enable `ufw` for `OpenSSH`, `80`, `443`.
2. Add 2 GB swap (`fallocate -l 2G /swapfile` -> `mkswap` -> `swapon` -> add to `/etc/fstab`).
3. Install Docker: `curl -fsSL https://get.docker.com | sudo sh`, then add your user to the `docker` group.
4. `sudo mkdir -p /srv/outfiqe && sudo chown $USER /srv/outfiqe`.
5. Put `docker-compose.prod.yml`, `Caddyfile`, and `.env.prod` in `/srv/outfiqe`. `chmod 600 .env.prod`.
6. `docker login ghcr.io` with a token that has only `read:packages`. Only the first bring-up below and
   manual rollbacks on the droplet use it: every deploy logs in with that run's own `GITHUB_TOKEN`
   and logs out again (see CI/CD), so an expired token here never breaks a deploy.
7. Point an `A` record for the API domain (Cloudflare, DNS-only / grey cloud) at the droplet IP.
8. First bring-up:
   ```
   cd /srv/outfiqe
   docker compose -f docker-compose.prod.yml --env-file .env.prod pull
   docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm \
     -e DATABASE_URL="$(grep -E '^DIRECT_DATABASE_URL=' .env.prod | cut -d= -f2-)" \
     --entrypoint node_modules/.bin/prisma api migrate deploy
   docker compose -f docker-compose.prod.yml --env-file .env.prod up -d
   curl https://<API_DOMAIN>/ready
   ```

## Filling in `.env.prod`

Copy `.env.prod.example` and replace every `######`. Notes:

- `IMAGE_REPO` — `ghcr.io/<github-owner>/outfiqe-api`. Must match the tags in `deploy.yml`.
- `IMAGE_TAG` — `latest` for manual runs; the deploy job overrides it with the commit SHA.
- `DATABASE_URL` — Supabase **pooled** string (port 6543), `?pgbouncer=true&connection_limit=3`.
- `DIRECT_DATABASE_URL` — Supabase **direct** string (port 5432). Used only for `prisma migrate deploy`, never at runtime.
- `REDIS_URL` / `IMAGE_QUEUE_REDIS_HOST` — both point at the internal `redis` service.
- `UPLOADS_DIR` / `IMAGE_STORAGE_ROOT_DIR` / `IMAGE_TEMP_UPLOAD_DIR` — keep under `/data`; they map to the shared volumes.
- `UPLOADS_MIN_FREE_DISK_MEGABYTES` — uploads are paused while the filesystem holding uploads has less free space than this. Default `4096`, deliberately above the 3072 MB a deploy needs, so user uploads cannot take the space the next deploy needs.
- `ALLOWED_ORIGINS` — every frontend origin, comma-separated. Tenant subdomains are matched against `TENANT_BASE_DOMAIN`, and when `APP_ENV` is `dev` or `prod` they are only accepted over `https`. An `http` origin works in a deployed environment only when it is listed here.

## CI/CD

- `ci.yml` runs on push and PRs to `main` and `dev` (lint, typecheck, unit, integration, build). The coverage gate runs on push to `main` only.
- `deploy.yml` runs after a successful `CI` run on `main` (or manually via `workflow_dispatch`). It builds and pushes the image tagged with the commit SHA and `latest`, copies `docker-compose.prod.yml` and `Caddyfile` to `/srv/outfiqe`, then over SSH: logs the droplet in to GHCR with the run's `GITHUB_TOKEN` (logged out again when the script exits), reclaims disk, checks free space, pulls, runs `prisma migrate deploy` against the direct URL, `up -d --remove-orphans`, reloads Caddy's config (see "Known gotchas" for why that step exists on its own), and polls `/ready`.
- The compose file and `Caddyfile` are shipped by the deploy, so the versions in git are the ones that run. Editing either directly on the droplet is pointless — the next deploy overwrites it. `.env.prod` is deliberately **not** copied: it holds secrets and lives only on the droplet.
- The `production` GitHub Environment gates the deploy job. Add a required reviewer there for a one-click approval.
- `keepalive.yml` curls `/ready` every three days so the Supabase free project does not pause.

### Required GitHub configuration

Environment `production` (or repo) secrets: `SSH_HOST`, `SSH_USER`, `SSH_KEY`, `API_DOMAIN`.
Repo variable: `API_DOMAIN` (for `keepalive.yml`).
`GITHUB_TOKEN` (automatic) pushes to GHCR and is also what the droplet pulls with during a deploy — no PAT
needed for either. A deploy once failed with `error from registry: denied` because the droplet was
pulling with a token stored on it by hand, which had expired; that is why the deploy now logs in itself.

### Rollback

Re-run `deploy.yml` via `workflow_dispatch` after resetting `main` to the previous commit, or on the droplet:
`export IMAGE_TAG=<previous-sha> && docker compose -f docker-compose.prod.yml --env-file .env.prod up -d`.

## Disk on the droplet

The droplet's disk is the binding constraint, and a full one breaks a deploy at the image pull with a `no space left on device` error from containerd. Cleanup therefore runs at the **start** of the deploy script, before the pull, not at the end — a deploy that dies partway still leaves the box cleaner than it found it, and a box that has already filled up heals itself on the next run instead of needing a manual SSH.

The cleanup is `docker image prune -af`, and the `-a` matters. A bare `docker image prune -f` only removes _dangling_ images, and a superseded API image is never dangling: every deploy pulls both `outfiqe-api:<sha>` and `outfiqe-api:latest`, so when `latest` moves on, the old image still carries its own `<sha>` tag and survives every prune forever. Roughly forty-five deploys' worth of images accumulated that way before this was caught.

`--filter "until=24h"` keeps the last day of images so an incident rollback can skip the network. Pruning older ones is safe for rollback regardless — `up -d` with an older `IMAGE_TAG` re-pulls it from GHCR. Images backing a running container are never removed by prune, so the live stack is not at risk.

The free-space preflight then fails loudly with `docker system df` output if cleanup did not reclaim enough, so the failure names the problem instead of surfacing as a truncated layer write.

Other things sharing that disk, worth checking first when space runs short: the `app-uploads` / `app-image-assets` / `app-image-temp` volumes (`STORAGE_DRIVER=local` puts every user upload on the droplet), the Redis AOF, and container logs — every service caps its logs via the `x-container-logging` anchor, which is what keeps a long-lived JSON log from becoming the next outage.

When clearing space by hand, never pass `--volumes` to `docker system prune`. It would destroy `app-uploads`, `app-image-assets`, and `redis-data`. Plain `docker image prune -af` leaves volumes alone.

If uploads are paused (`UPLOADS_UNAVAILABLE`, with an "Uploads paused" line in the API log), free space on the droplet or move uploads off it; lowering `UPLOADS_MIN_FREE_DISK_MEGABYTES` below what a deploy needs only moves the failure to the next deploy.

## Known gotchas

- **The visitor's IP reaches the API through two proxies, and only a secret proves it.** Browsers call `outfiqe.com/api`, which Vercel forwards to Caddy and then the API, so the address the API sees by itself is one of Vercel's, shared by every visitor. Rate limits and audit logs need the real one. `apps/web/vercel.json` adds an `x-origin-secret` header to every `/api` request, and Vercel replaces any value a visitor sends. When it matches `ORIGIN_SECRET`, `shared/middlewares/client-ip.ts` in the API takes the visitor's address from `x-vercel-forwarded-for`. A request straight to `api.outfiqe.com` has no valid secret, so it can't fake an address. Set `ORIGIN_SECRET` to the same value in Vercel and `.env.prod`. If it is missing or differs, nothing breaks, but all visitors fall back to sharing Vercel's addresses.

- **Syncing a new `Caddyfile` to the droplet does not make Caddy use it.** `caddy` mounts the file
  read-only (`./Caddyfile:/etc/caddy/Caddyfile:ro`) and its service definition in
  `docker-compose.prod.yml` never changes, so `docker compose up -d` sees nothing different and
  leaves the already-running container alone — it keeps serving whatever config it loaded at its
  last start, no matter what the file on disk now says. A real incident: a fix that made
  `resolveTenant` prefer `X-Forwarded-Host` shipped correctly to the API, but Caddy's Caddyfile
  needed the matching `header_up X-Forwarded-Host {http.request.header.X-Forwarded-Host}` (Caddy's
  own default overwrites that header from its own `Host` otherwise) — and kept silently discarding
  it after the deploy anyway, because the file changed on disk but the running Caddy process never
  reloaded. `deploy.yml` now runs `docker compose exec caddy caddy reload --config
/etc/caddy/Caddyfile` right after `up -d`, which is a zero-downtime config swap, not a restart —
  so this is the one config file where a deploy needing to touch the _running_ process, not just
  the file on disk, is load-bearing.
- Build the image on `linux/amd64` (the workflow does). Building on an ARM Mac needs `--platform=linux/amd64` or `sharp` fails at runtime.
- The runtime image runs the app with `tsx` (no compile-to-`dist` step). This sidesteps the `#alias -> ./src/*` import map and the Prisma 7 TypeScript client both needing a build. Compiling to `dist` is a later optimisation.
- `prisma migrate deploy` cannot run through the pooled connection — always use `DIRECT_DATABASE_URL`.
- On a 1 GB droplet, cap `sharp` concurrency and set BullMQ worker concurrency low via the `IMAGE_*_WORKER_CONCURRENCY` env vars; keep the 2 GB swap.
- **`ADMIN_URL` is `https://outfiqe.com/admin` — the bare base domain, never a reserved subdomain
  such as `admin.` or `www.`.** The API refuses to boot if it sits on one, because platform
  invite and notification emails are built straight from it and would otherwise send staff to a
  host that isn't the platform's real address. Tenant links are unaffected: they keep only the
  protocol, port and path from this value and swap in the tenant's own subdomain.
- **`ADMIN_URL` must always carry the `/admin` path** (`https://outfiqe.com/admin`, not
  `https://outfiqe.com`) — the admin SPA's own `vite.config.ts`/router hard-code that basepath,
  so it 404s or fails to route on any URL missing it, on any hostname. `buildOrganizationAdminUrl`
  (`apps/api/src/modules/crm-access`) builds every CRM invite/notification link straight from this
  env var and has no way to add the path back in if it's missing — a bare `ADMIN_URL` silently
  produces a real, wrong, live link (`daraz.outfiqe.com/crm` instead of `daraz.outfiqe.com/admin/crm`)
  that only surfaces when someone actually clicks it. Because `.env.prod` is not shipped by the
  deploy and lives only on the droplet, fixing the checked-in `.env.prod.example` doesn't fix an
  already-provisioned server — edit `/srv/outfiqe/.env.prod` directly and recreate the `api`/`worker`
  containers (`docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --force-recreate
api worker`) for the corrected value to actually take effect.
