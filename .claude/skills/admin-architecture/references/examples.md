# Admin examples

Copied from the code. A line with only `// ...` marks lines left out. If a snippet no longer matches its file, the file is right.

## Api object with status, search and cursor

From `apps/admin/src/features/withdraw-requests/api/withdrawRequestsApi.ts`:

```ts
  async list(
    status?: WithdrawRequestStatusValue,
    { searchTerm, cursor }: { searchTerm?: string; cursor?: string } = {},
  ): Promise<WithdrawRequestPage> {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (searchTerm) params.set("q", searchTerm);
    if (cursor) params.set("cursor", cursor);

    const query = params.toString();
    const res = await apiClient.get<WithdrawRequestPage>(
      `/withdraw/admin/requests${query ? `?${query}` : ""}`,
    );
    return withdrawRequestPageSchema.parse(res.data);
  },
```

## List and count hooks under one key

From `apps/admin/src/features/withdraw-requests/hooks/useInfiniteWithdrawRequests.ts`:

```ts
return useInfiniteCursorPage([...WITHDRAW_REQUESTS_QUERY_KEY, status, searchTerm], (cursor) =>
  withdrawRequestsApi.list(status, { searchTerm, cursor }),
);
```

From `apps/admin/src/features/withdraw-requests/hooks/useWithdrawRequestCounts.ts`:

```ts
export const useWithdrawRequestCounts = (searchTerm: string) =>
  useQuery({
    queryKey: [...WITHDRAW_REQUESTS_QUERY_KEY, "counts", searchTerm],
    queryFn: () => withdrawRequestsApi.countByStatus(searchTerm),
  });
```

## Write hook

From `apps/admin/src/features/brand-returns/hooks/useConfirmBrandReturn.ts`:

```ts
export const useConfirmBrandReturn = () =>
  useApiMutation({
    mutationFn: (brandReturnId: string) => brandReturnsApi.confirm(brandReturnId),
    invalidateKeys: [BRAND_RETURNS_QUERY_KEY, BRAND_PRODUCTS_QUERY_KEY],
    successMessage: "Thanks. Items in good condition are back in your stock.",
  });
```

## Record list

From `apps/admin/src/features/withdraw-requests/components/WithdrawRequestsListSection.tsx`:

```tsx
  const { canUse } = usePlatformPermissions();
  const canManageWithdrawals = canUse(PLATFORM_MANAGE_PERMISSION.WITHDRAWALS);
  const [tab, setTab] = useSearchFilter("status", WITHDRAW_REQUESTS_STATUS_FILTER);
// ...
  const { searchText, setSearchText, searchTerm } = useRecordSearch();
// ...
      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search withdraw requests",
          placeholder: "Person or brand name",
        }}
      >
        <RecordFilterChips
          label="Filter by status"
          options={statusFilterOptions}
          value={tab}
          onChange={setTab}
        />
      </RecordToolbar>

      <RecordList
        label="Withdraw requests"
        noun={WITHDRAW_REQUEST_NOUN}
        records={requests}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load requests." : null}
        onRetry={() => void refetch()}
        emptyMessage={searchTerm ? `No requests match "${searchTerm}".` : "Nothing here right now."}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
```

This section hides its actions from people who can only read. On a new page show them disabled with `disabledReason`, as the brand pages do.

## Reject with a reason

From `apps/admin/src/features/withdraw-requests/components/WithdrawRequestsListSection.tsx`:

```tsx
<TextPromptModal
  open={rejectTargetId !== null}
  title="Reject withdrawal request"
  label="Reason for rejecting this request"
  confirmLabel="Reject"
  pendingLabel="Rejecting…"
  isPending={reject.isPending}
  onConfirm={(reason) => {
    if (rejectTargetId) reject.mutate({ id: rejectTargetId, reason });
  }}
  onCancel={() => setRejectTargetId(null)}
/>
```

## Brand page behind a permission

From `apps/admin/src/features/brand-returns/components/BrandReturnsPage.tsx`:

```tsx
export const BrandReturnsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.RETURNS_HANDLE}>
    <BrandReturnsPageContent />
  </BrandPermissionGate>
);
```

## Button that explains why it is off

From `apps/admin/src/features/brand-products/components/BrandProductsPage.tsx`:

```tsx
              disabledReason={getBlockedReason(BRAND_PERMISSION.PRODUCTS_CREATE)}
```

## Menu items

From `apps/admin/src/components/adminSidebarNavItems.ts`:

```ts
  {
    id: "withdraw-requests",
    href: "/withdraw-requests",
    label: "Withdrawal requests",
    icon: BanknoteArrowUp,
    group: "finance",
  },
// ...
  {
    id: "brand-products",
    href: "/brand/products",
    label: "Products",
    icon: Shirt,
    permissionKey: BRAND_PERMISSION.PRODUCTS_VIEW,
    requiresLinkedBrand: true,
  },
```

## Integration test setup

From `apps/admin/src/features/withdraw-requests/components/WithdrawRequestsListSection.integration.test.tsx`:

```tsx
const okJson = (data: unknown) => HttpResponse.json({ success: true, message: "ok", data });
// ...
beforeEach(() => {
  mswServer.use(http.get(COUNTS_URL, () => okJson(NO_REQUEST_COUNTS)));
});

const renderSection = () =>
  renderWithRouter(
    <>
      <WithdrawRequestsListSection />
      <Toaster />
    </>,
    { path: "/withdraw-requests" },
  );
```
