---
name: api-architecture
description: How to build and change code in apps/api (Express, Zod, Prisma) - which module to copy, folder layout, naming, layers, guards, transactions, events, jobs, tests and the API reference. Load before adding or editing any module, endpoint, repository, job, event handler or migration in apps/api.
---

# API architecture

The rules are in `CLAUDE.md` ("API", "Production bar", "Testing", "Database migrations and releases"). The full layout rules are in `apps/api/README.md`. This skill says which code to copy and in what order to work.

## Copy from these modules

Paths are under `apps/api/src/modules/`.

| Task                                                           | Copy                                                                   |
| -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Signed-in user manages their own records                       | `addresses`                                                            |
| Public list that is cached and edited by staff                 | `product-types`                                                        |
| Staff queue: search, status filter, counts, approve and reject | `withdraw` (`withdraw.routes.ts`, `review/review.service.ts`)          |
| Anything that moves money                                      | `withdraw/review`, then `orders/checkout`                              |
| CRM records with role permissions                              | `crm-tickets`                                                          |
| Brand endpoint used by the brand account and the workspace     | `logistics/returns` (`brand-return.*`)                                 |
| Staff create, edit and switch off, with public use             | `coupons` (`redemption/` holds the customer side)                      |
| Long flow in one transaction                                   | `orders/checkout`                                                      |
| Large module split into topics                                 | `creator-looks` for the layout, `logistics` for many topics            |
| Announce a change (notification, socket, stock alert)          | `outfit-offers/outfit-offer.notifications.ts`                          |
| Scheduled work                                                 | `support/support.lifecycle.ts`, listed in `src/jobs/scheduled-jobs.ts` |

Copy `creator-looks` for its folders, not its file sizes: its root service and repository are over the 400-line limit.

## Files

```
<module>/
  <name>.routes.ts            required: routes and their middleware
  <name>.controller.ts        required: request in, response out
  <name>.service.ts           required: business rules, transactions, events
  <name>.repository.ts        required when it touches the database
  <name>.schemas.ts           required when it takes input
  <name>.types.ts             required: record, input and response shapes
  <name>.integration.test.ts  required
  README.md                   required
  <name>.utils.ts             pure helpers and toPublicX mappers
  <name>.constants.ts         limits, page sizes, lookup maps
  <name>.errors.ts            errors the module throws more than once
  <name>.guards.ts            load-or-throw checks shared by several topics
  <name>.lifecycle.ts, <name>.jobs.ts   scheduled work
  <name>.outbox.ts, <name>.notifications.ts   outbox handlers
  <topic>/<topic>.service.ts  topic folders, once a file passes about 400 lines
```

## Naming

| Thing           | Pattern                              | Example                                           |
| --------------- | ------------------------------------ | ------------------------------------------------- |
| Folder          | kebab-case, usually plural           | `product-types/`                                  |
| File prefix     | see the note below                   | `address.service.ts` in `addresses/`              |
| Exported object | `<module><Layer>`                    | `addressService`                                  |
| Topic object    | `<module><Topic><Layer>`             | `withdrawReviewService`, `creatorLookFeedService` |
| Schema and type | `<action><Thing>Schema` + `z.infer`  | `createAddressSchema`, `CreateAddressBody`        |
| Query schema    | `list<Things>QuerySchema`            | `listTicketsQuerySchema`, `ListTicketsQuery`      |
| Mapper          | `toPublic<Thing>`, `to<Thing>Record` | `toPublicSavedAddress`                            |
| Error code      | `SCREAMING_SNAKE_CASE`               | `ADDRESS_LIMIT_REACHED`                           |
| Rate limit name | kebab-case, unique                   | `saved-address-write`                             |
| Path for staff  | `/api/<module>/admin/...`            | `/api/withdraw/admin/requests/counts`             |

File prefixes come in two styles, singular (`address.`) and equal to the folder (`crm-tickets.`). There is no agreed standard. Inside a module keep its own style. For a new module use the style of the module you copy.

## What each layer does

- **Routes:** guard, then rate limit, then `validate(...)`, then the controller. Put shared guards in one named array and spread it.
- **Controller:** `requireAuthPrincipal(res)`, `validated.body<T>(res)`, one service call, `sendSuccess(...)`. No rules and no Prisma.
- **Service:** rules, transactions, `AppError`, events. Returns public shapes, never raw rows.
- **Repository:** every Prisma call. Methods that can run in a transaction take `client: DbClient = prisma` last.

A service may call another module's service or repository, including a topic file such as `logistics/rider-pay/rider-pay.repository.js`. A topic file never imports its own module's root service or repository: that cycle crashes at startup.

### Guards

| Caller                        | Guard                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Any signed-in, active account | `...requireActiveAuth`                                                                                        |
| Shopper                       | `requireAuth, requireRole(UserRole.CUSTOMER)`                                                                 |
| Outfiqe staff                 | `platformGuards.<area>Read` / `<area>Manage`, or `requirePlatformRole("platform:<area>:read", ...)`           |
| Staff page in the admin menu  | also `requirePlatformNavItem("<nav key>")` when the key is in `SERVER_ENFORCED_PLATFORM_NAV_KEYS`             |
| Brand workspace member        | `resolveTenant, requireAuth`, then `requirePermission("<area>:<action>")`                                     |
| Paid CRM feature              | add `requireAdvancedCrmFeatures` after `requireAuth`                                                          |
| Brand account or brand staff  | `...requireActiveAuth, requireBrandWorker`, and `requireBrandAccess(actor, BrandPermission.X)` in the service |

For staff routes, reading accepts the read key or the manage key, and changing accepts only the manage key.

`requireBrandWorker` only proves the caller belongs to the brand. **The role's permission is checked in the service**: the controller builds the actor with `buildBrandActor(req, res)` and the service calls `requireBrandAccess` first. A brand endpoint without that call lets every member of the brand use it. Copy `logistics/returns/brand-return.service.ts`.

## Recipe: a new module or endpoint

1. Name the module you copy and list the files you will add or change.
2. **Schema change?** Edit `apps/api/prisma/schema.prisma`, create the migration with `pnpm --filter @outfiqe/api db:migrate`, and add indexes for what you filter and sort on. Show the ⚠️ DATABASE MIGRATION warning.
3. Write schemas, types, repository, service, controller, routes, in that order.
4. Mount new routes in `src/app.ts` with the others (`app.use("/api/<module>", <module>Routes)`).
5. **New permission.** Staff keys go in `platform-access/platform-access.constants.ts`. Brand keys go in `src/shared/constants/enums/brand-permission.enum.ts` and `crm-access/crm-access.constants.ts`. Permissions are also rows in the database, so ship a migration that adds the row and gives it to the roles that need it. Copy `prisma/migrations/20261219120000_add_products_create_permission`.
6. **New staff page:** add its key in `packages/utils/src/platform-nav` (also to `SERVER_ENFORCED_PLATFORM_NAV_KEYS` when the API checks it) and its permissions in `packages/utils/src/platform-access`.
7. Outbox handler: register it in `src/processes/consumers.ts`. Job: add it to `src/jobs/scheduled-jobs.ts`.
8. Write the integration test beside the module. Put shared setup in `src/testing/integration/<module>-fixtures.ts`.
9. Write tests for every new file. Coverage counts everything under `src/`, so an untested file lowers it.
10. Write or update the module README.
11. Regenerate the API reference: `pnpm --filter @outfiqe/api docs:openapi`.
12. Changed a response or a request? List every caller in `apps/web`, `apps/admin` and `packages`, and update their Zod schemas in the same change.

## Patterns to copy

Longer examples are in [references/examples.md](references/examples.md): routes, repository list with counts, status change, transaction with retry, outbox event, integration test.

**A status change is one conditional update.** The `where` holds the status you expect, so two staff members cannot both win. No row changed means 409.

From `apps/api/src/modules/withdraw/withdraw.repository.ts`:

```ts
  async approveDirect(id: string, adminId: string, client: DbClient = prisma): Promise<boolean> {
    const result = await client.withdrawRequest.updateMany({
      where: { id, status: WithdrawRequestStatus.PENDING },
```

**Ownership is checked in the query**, so another person's record is simply not found.

From `apps/api/src/modules/addresses/address.repository.ts`:

```ts
return client.savedAddress.findFirst({ where: { id, userId } });
```

## Current standards and their older versions

New code uses the first column. Leave old code alone unless the task is to change it.

| Use                                                                                 | Older version, do not copy                                           |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Prisma calls in the repository                                                      | Prisma calls inside a service (`platform-roles`, `business-details`) |
| `<name>.errors.ts` once an error is used twice (`withdrawErrors.notFound()`)        | The same `new AppError(...)` written out several times               |
| `q` for a search parameter, limited by `SEARCH_QUERY_MAX_LENGTH`                    | `search`                                                             |
| `buildCursorPage(rows, limit, getCursor)` with `take: limit + NEXT_PAGE_PROBE_ROWS` | Slicing the page and working out `nextCursor` by hand                |
| `toStatusCounts` with `groupBy` for a `/counts` endpoint                            | One count query per status                                           |
| Outbox: `enqueueOutboxEvent(tx, ...)` inside the transaction                        | `eventBus.publish` after commit. Existing Redis Streams events stay  |
| `date-fns/<function>` for date maths                                                | `Date.now() + ms`, or the `date-fns` barrel                          |
| `formatRupees` from `@outfiqe/utils` in emails, notifications and messages          | `Rs 1,00,000`, or `en-IN` number formatting                          |

## Do not

- Do not check a status, limit or stock level and then write in a separate step. Use a conditional update, a unique index, or a Serializable transaction.
- Do not call another service, send an email or publish an event inside a transaction. Enqueue an outbox event instead.
- Do not assume an event or job runs once. Handlers must be safe to run twice.
- Do not send Prisma errors, ids of other people's records or internal reasons to the client.
- Do not add a guard middleware without `describeRouteHandler` and a matching entry in `src/testing/openapi/openapi.access.ts`.
- Do not register an interval or cron in `index.ts` or a process file.
- Do not edit `openapi.json` or `examples.json` by hand.
- Do not run the full API integration suite on a developer machine. It runs in the pull request.

## Before you finish

- [ ] Every route has a guard, validation, and a rate limit if a script could hammer it.
- [ ] Lists have a limit, a cursor and an index that matches the sort.
- [ ] Tests cover success, 401 or 403, 404 for someone else's record, 409 for a repeated change, 422 for bad input, and the page limits.
- [ ] Writes that belong together share one transaction.
- [ ] The README and `openapi.json` match the code, and every new file has tests.
- [ ] A migration is announced with the warning from `CLAUDE.md`.
- [ ] You named the existing file each new file mirrors.
