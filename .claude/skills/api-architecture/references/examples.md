# API examples

Copied from the code. A line with only `// ...` marks lines left out. If a snippet no longer matches its file, the file is right.

## Routes: guard, limit, validate, controller

From `apps/api/src/modules/addresses/address.routes.ts`:

```ts
const writeRateLimit = rateLimit({
  namespace: "saved-address-write",
  windowMs: WRITE_WINDOW_MS,
  max: WRITE_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many address changes. Please wait a moment and try again.",
});

const requireShopper = [requireAuth, requireRole(UserRole.CUSTOMER)];
// ...
addressRoutes.patch(
  "/:id",
  ...requireShopper,
  writeRateLimit,
  validate({ params: addressIdParamSchema, body: updateAddressSchema }),
  addressController.update,
);
```

## Staff guards

From `apps/api/src/modules/withdraw/withdraw.routes.ts`:

```ts
const requireWithdrawRequestsRead = [
  ...requirePlatformRole("platform:withdraw:read", "platform:withdraw:manage"),
  requirePlatformNavItem("withdraw-requests"),
];
const requireWithdrawRequestsMutationAdmin = [
  ...requirePlatformRole("platform:withdraw:manage"),
  requirePlatformNavItem("withdraw-requests"),
];
```

## Brand workspace guards

From `apps/api/src/modules/crm-tickets/crm-tickets.routes.ts`:

```ts
const tenantChain = [resolveTenant, requireAuth, requireAdvancedCrmFeatures] as const;
const writeChain = [...tenantChain, crmWriteRateLimit] as const;
// ...
crmTicketsRoutes.patch(
  "/tickets/:ticketId/status",
  ...writeChain,
  requirePermission(TICKETS_WRITE),
  validate({ params: ticketIdParamsSchema, body: changeStatusSchema }),
  crmTicketsController.changeStatus,
);
```

## Controller

From `apps/api/src/modules/addresses/address.controller.ts`:

```ts
  async create(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const body = validated.body<CreateAddressBody>(res);
    const address = await addressService.create(userId, body);
    sendSuccess(res, address, "Address saved.", HTTP_STATUS.CREATED);
  },
```

## Query schema with search, status, cursor and limit

From `apps/api/src/modules/withdraw/withdraw.schemas.ts`:

```ts
const requesterSearchSchema = z.string().trim().max(SEARCH_QUERY_MAX_LENGTH).optional();

export const listAdminWithdrawRequestsQuerySchema = z.object({
  q: requesterSearchSchema,
  status: z.enum(WithdrawRequestStatus).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});
export type ListAdminWithdrawRequestsQuery = z.infer<typeof listAdminWithdrawRequestsQuerySchema>;

export const countAdminWithdrawRequestsQuerySchema = z.object({ q: requesterSearchSchema });
```

## Paged list and counts

The repository fetches one extra row and the service turns it into a page. Sort by a second, unique column so pages never skip or repeat a row. New code writes the two numbers as `NEXT_PAGE_PROBE_ROWS` and `CURSOR_ROW_SKIP` from `#lib/pagination.utils.js`.

From `apps/api/src/modules/withdraw/withdraw.repository.ts`:

```ts
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
// ...
  async countAllAdminByStatus(q?: string): Promise<Record<WithdrawRequestStatus, number>> {
    const statusRows = await prisma.withdrawRequest.groupBy({
      by: ["status"],
      where: q ? requesterNameWhere(q) : {},
      _count: { _all: true },
    });
    return toStatusCounts(NO_WITHDRAW_REQUESTS_BY_STATUS, statusRows);
  },
```

From `apps/api/src/modules/withdraw/review/review.service.ts`:

```ts
const rows = await withdrawRepository.listAllAdmin(query);
const { items: pagedRows, nextCursor } = buildCursorPage(rows, query.limit, (row) => row.id);

return { items: pagedRows.map(toAdminWithdrawRequestView), nextCursor };
```

## Status change that reports a conflict

From `apps/api/src/modules/withdraw/review/review.service.ts`:

```ts
const rejected = await withdrawRepository.reject(requestId, adminId, reason);
if (!rejected) {
  throw new AppError(
    "INVALID_TRANSITION",
    "This request can no longer be rejected from its current state.",
    HTTP_STATUS.CONFLICT,
  );
}
```

## Transaction with retry

For a rule that spans several rows, such as "at most 15 addresses" or "only one default".

From `apps/api/src/modules/addresses/address.service.ts`:

```ts
const runDefaultInvariantTransaction = <T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> =>
  runWithDeadlockRetry(() =>
    prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }),
  );
```

## Module errors

From `apps/api/src/modules/withdraw/withdraw.errors.ts`:

```ts
export const withdrawErrors = {
  notFound: () => new AppError("NOT_FOUND", "Withdraw request not found.", HTTP_STATUS.NOT_FOUND),
};
```

## Outbox event

The event is saved in the same transaction as the change. The handler checks the payload, because it was stored as JSON. Add the topic and its queue in `apps/api/src/shared/outbox/outbox.constants.ts`.

From `apps/api/src/modules/outfit-offers/outfit-offer.notifications.ts`:

```ts
export const queueOfferNotice = async (
  tx: Prisma.TransactionClient,
  notice: OfferNotice,
): Promise<void> => {
  await enqueueOutboxEvent(tx, {
    topic: OUTBOX_TOPIC.OUTFIT_OFFER_NOTICE,
    aggregateId: notice.offerId,
    payload: notice,
  });
};
// ...
export const registerOutfitOfferNotificationHandlers = (): void => {
  registerOutboxHandler(OUTBOX_TOPIC.OUTFIT_OFFER_NOTICE, sendOfferNotice);
};
```

## Integration test setup

Tests go through HTTP against the real app, database and Redis.

From `apps/api/src/modules/addresses/address.integration.test.ts`:

```ts
import { redis } from "#redis/redis.client.js";
import { findSeededDistrict, findSeededMunicipality } from "#test/integration/location-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
// ...
beforeEach(async () => {
  await redis.flushdb();
// ...
const authHeaderFor = (userId: string) => {
  const { accessToken } = generateTokenpair({ sub: userId, role: UserRole.CUSTOMER });
  return `Bearer ${accessToken}`;
};
```
