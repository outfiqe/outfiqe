# Web examples

Copied from the code. A line with only `// ...` marks lines left out. If a snippet no longer matches its file, the file is right.

## Api object

From `apps/web/src/features/addresses/api/addressApi.ts`:

```ts
const BASE_PATH = "/addresses";

export const addressApi = {
  async list(): Promise<Address[]> {
    const res = await apiClient.get<Address[]>(BASE_PATH);
    return savedAddressListSchema.parse(res.data);
  },
```

## Read hook with a named key

From `apps/web/src/features/addresses/hooks/useAddresses.ts`:

```ts
export const useAddresses = () => {
  const { isShopper } = useAuth();

  return useQuery({
    queryKey: ADDRESSES_QUERY_KEY,
    queryFn: () => addressApi.list(),
    enabled: isShopper,
  });
};
```

## Write hook that shows its own messages

From `apps/web/src/features/brand-dashboard/returns/hooks/useConfirmBrandReturn.ts`:

```ts
export const useConfirmBrandReturn = () =>
  useApiMutation<BrandReturn, ApiClientError, string>({
    mutationFn: (brandReturnId) => brandReturnApi.confirm(brandReturnId),
    invalidateKeys: [BRAND_RETURNS_QUERY_KEY],
    successMessage: "Thanks. Items in good condition are back in your stock.",
    errorMessage: getErrorMessage,
  });
```

## Form in a modal

React Hook Form with the Zod schema. A failed save shows in a `FormBanner` and keeps what the person typed.

From `apps/web/src/features/addresses/components/AddressFormModal.tsx`:

<!-- prettier-ignore -->
```tsx
  const form = useForm<AddressFormInput>({
    resolver: zodResolver(addressFormSchema),
    defaultValues: toDefaultValues(address),
    mode: "onBlur",
  });
// ...
          {activeMutation.isError && (
            <FormBanner className="mb-4">{getErrorMessage(activeMutation.error)}</FormBanner>
          )}

          <FormField
            control={form.control}
            name="label"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Label (optional)</FormLabel>
                <FormControl>
                  <Input placeholder="Home, Office…" autoComplete="off" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
```

## Signed-in page

From `apps/web/src/app/(dashboard)/settings/addresses/page.tsx`:

```tsx
export const metadata: Metadata = { title: "Addresses" };

const DashboardAddressesPage = async () => {
  await requireAuthedSession("/settings/addresses");
```

## First page loaded on the server

The hook in the browser uses the same query key, so it starts with this data.

From `apps/web/src/app/(dashboard)/manage-returns/page.tsx`:

```tsx
const { user, accessToken } = await requireDashboardSession("/manage-returns");
if (user.role !== UserRole.BRAND_OWNER) redirect("/profile");

const queryClient = getQueryClient();
await queryClient.prefetchInfiniteQuery({
  queryKey: BRAND_RETURNS_QUERY_KEY,
  queryFn: () => getBrandReturnsFirstPageServer(accessToken),
  initialPageParam: undefined,
  getNextPageParam: getNextCursorPageParam,
});

return (
  <HydrationBoundary state={dehydrate(queryClient)}>
    <ReturnsSection />
  </HydrationBoundary>
);
```

## Cached server fetcher

It returns an empty result when the API fails, so one slow section never breaks a public page. Decide what the empty result looks like before you copy this.

From `apps/web/src/features/collections/api/getCollectionsServer.ts`:

```ts
export const getHomepageCollectionsServer = async (): Promise<PublicCollection[]> => {
  try {
    const raw = await serverApiRequest<CollectionPage>(`/collections?limit=${HOMEPAGE_LIMIT}`, {
      revalidateSeconds: SHARED_CONTENT_REVALIDATE_SECONDS,
      cacheTags: [SERVER_CACHE_TAGS.collections],
    });
    return collectionPageSchema.parse(raw).collections;
  } catch {
    return [];
  }
};
```

## Public page metadata

From `apps/web/src/app/collections/page.tsx`:

```tsx
export const metadata: Metadata = buildPageMetadata({
  title: "Fashion collections",
  description:
    "Shop Outfiqe's curated collections of seasonal edits, festive looks and occasion picks, pulled from every Nepali brand we carry.",
  path: "/collections",
```

## Shared brand row

The shared component draws the row. Each app passes its own link and image components.

From `apps/web/src/features/brand-dashboard/returns/components/ReturnsSection.tsx`:

```tsx
<BrandReturnRow
  {...brandPlatformComponents}
  brandReturn={brandReturn}
  href={fulfilmentGroupId ? `/manage-orders/${fulfilmentGroupId}` : undefined}
  isConfirming={confirmReturn.isPending && confirmReturn.variables === id}
  onConfirm={() => confirmReturn.mutate(id)}
/>
```

## List states

From `apps/web/src/features/orders/components/OrdersListBody.tsx`:

```tsx
if (orders.length === 0 && ordersQuery.isError) {
  return (
    <LoadErrorNotice
      align="center"
      className="py-14"
      message="We couldn't load your orders. Check your connection and try again."
      onRetry={() => void ordersQuery.refetch()}
    />
  );
}
```

## Integration test setup

`createQueryClientWrapper()` in `apps/web/src/testing/integration/queryClientWrapper.tsx` builds the query client for you. Mock endpoints inside the test file.

From `apps/web/src/features/addresses/components/AddressList.integration.test.tsx`:

```tsx
import { mswServer } from "@test/integration/msw/server";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
// ...
const listResponse = (addresses: SavedAddress[]) =>
  HttpResponse.json({ success: true, message: "ok", data: addresses });
```
