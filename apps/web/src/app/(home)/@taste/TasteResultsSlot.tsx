import { getNextCursorPageParam, parseProductAudience } from "@outfiqe/utils";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { cookies } from "next/headers";

import { getServerAccessToken } from "@/features/auth/api/serverAuth";
import {
  getCategoriesServer,
  getTastePreferencesServer,
  parseTasteCookie,
  resolveStoredTasteSlugs,
  TASTE_CATEGORIES_COOKIE_NAME,
  TASTE_PREFERENCES_QUERY_KEY,
} from "@/features/categories";
import {
  CategoryResults,
  CategorySelectionProvider,
  resolveActiveCategorySlug,
  resolveDisplayCategories,
  TasteCategories,
} from "@/features/landing";
import {
  getProductsFirstPageServer,
  getProductTypesServer,
  productListQueryKey,
} from "@/features/products";
import { ALL_TYPE_ID } from "@/shared/components/CategoryTypeFilters";
import { isFeatureOnForEveryoneServer } from "@/shared/lib/featureFlagsServer";
import { getQueryClient } from "@/shared/lib/getQueryClient";

interface TasteResultsSlotProps {
  categorySlug?: string;
  typeId?: string;
  audienceParam?: string;
}

export const TasteResultsSlot = async ({
  categorySlug,
  typeId,
  audienceParam,
}: TasteResultsSlotProps) => {
  const queryClient = getQueryClient();

  const [cookieStore, accessToken] = await Promise.all([cookies(), getServerAccessToken()]);
  const cookieTasteSlugs = parseTasteCookie(cookieStore.get(TASTE_CATEGORIES_COOKIE_NAME)?.value);
  const signedInTasteSlugs = accessToken ? await getTastePreferencesServer(accessToken) : null;
  const storedTasteSlugs = resolveStoredTasteSlugs(signedInTasteSlugs, cookieTasteSlugs);

  await queryClient.prefetchQuery({ queryKey: ["categories"], queryFn: getCategoriesServer });
  const categories = await getCategoriesServer();

  const deepLinkedSlug = categorySlug ?? null;
  const displayCategories = resolveDisplayCategories(categories, storedTasteSlugs, deepLinkedSlug);
  const activeCategorySlug = resolveActiveCategorySlug(displayCategories, deepLinkedSlug);
  const activeType = typeId && typeId !== ALL_TYPE_ID ? typeId : undefined;
  const audience = parseProductAudience(audienceParam);

  if (accessToken) {
    queryClient.setQueryData(TASTE_PREFERENCES_QUERY_KEY, signedInTasteSlugs);
  }

  const [isAudienceFilterOn] = await Promise.all([
    isFeatureOnForEveryoneServer("audience_filter"),
    queryClient.prefetchQuery({ queryKey: ["product-types"], queryFn: getProductTypesServer }),
    activeCategorySlug
      ? queryClient.prefetchInfiniteQuery({
          queryKey: productListQueryKey({
            category: activeCategorySlug,
            type: activeType,
            audience,
          }),
          queryFn: async () => {
            const firstPage = await getProductsFirstPageServer({
              category: activeCategorySlug,
              type: activeType,
              audience,
            });
            if (!firstPage) throw new Error("Products first page unavailable during prefetch");
            return firstPage;
          },
          initialPageParam: undefined,
          getNextPageParam: getNextCursorPageParam,
        })
      : Promise.resolve(),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <CategorySelectionProvider
        serverResolvedTasteSlugs={storedTasteSlugs}
        isAudienceFilterOnFromServer={isAudienceFilterOn}
      >
        <TasteCategories />
        <CategoryResults />
      </CategorySelectionProvider>
    </HydrationBoundary>
  );
};
