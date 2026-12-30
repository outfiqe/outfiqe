"use client";

import { Skeleton } from "@outfiqe/design-system";
import { PRODUCT_SORT } from "@outfiqe/utils";

import { ProductGridSkeleton } from "@/components/ProductGridSkeleton";
import { useAuth } from "@/features/auth/context/AuthContext";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { ProductCard } from "@/features/landing/components/ProductCard";
import { toExploreProduct } from "@/features/products/api/toExploreProduct";
import { ProductsLoadError } from "@/features/products/components/ProductsLoadError";
import { useInfiniteProducts } from "@/features/products/hooks/useInfiniteProducts";
import { ALL_AUDIENCES, AudienceFilter } from "@/shared/components/AudienceFilter";
import { ALL_TYPE_ID, CategoryTypeFilters } from "@/shared/components/CategoryTypeFilters";
import { TRENDING_RANKS } from "@/shared/components/TrendingRankBadge";
import { useLoadMoreOnVisible } from "@/shared/hooks/useLoadMoreOnVisible";
import { formatResultCount } from "@/shared/lib/formatCount";

import { useShopFilters } from "../hooks/useShopFilters";
import { ShopEmptyState } from "./ShopEmptyState";
import { ThriftOnlyToggle } from "./ThriftOnlyToggle";

export const ShopResults = () => {
  const { isAuthResolved } = useAuth();
  const {
    categorySlug,
    sort,
    type,
    isNavigatingType,
    selectType,
    thriftOnly,
    toggleThriftOnly,
    isAudienceFilterEnabled,
    isAudienceUndecided,
    audience,
    isNavigatingAudience,
    selectAudience,
    clearThriftAndAudience,
  } = useShopFilters();

  const categories = useCategories();
  const category = categorySlug
    ? categories.data?.find((candidate) => candidate.slug === categorySlug)
    : undefined;
  const isResolvingCategory = Boolean(categorySlug) && categories.isLoading;

  const {
    data: productsPages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isError: hasProductsLoadFailed,
    isLoading,
    refetch: retryLoadingProducts,
  } = useInfiniteProducts({
    category: category?.slug,
    type: type === ALL_TYPE_ID ? undefined : type,
    audience: audience === ALL_AUDIENCES ? undefined : audience,
    sort,
    thrift: thriftOnly ? true : undefined,
    enabled: isAuthResolved && !isResolvingCategory && !isAudienceUndecided,
  });

  const sentinelRef = useLoadMoreOnVisible(
    () => fetchNextPage(),
    Boolean(hasNextPage) && !isFetchingNextPage,
  );

  if (isResolvingCategory || !isAuthResolved || isAudienceUndecided) {
    return <ProductGridSkeleton className="mt-8" />;
  }

  const showLoadingGrid = isLoading || isNavigatingType || isNavigatingAudience;
  const products = productsPages?.pages.flatMap((page) => page.products) ?? [];
  const firstPage = productsPages?.pages[0];

  const showTrendingRanks = sort === PRODUCT_SORT.TRENDING;

  return (
    <div>
      {firstPage ? (
        <p className="min-h-5 text-sm text-muted-foreground">
          {formatResultCount(firstPage.total, firstPage.brandCount)}
        </p>
      ) : (
        !hasProductsLoadFailed && <Skeleton className="h-4 w-40" />
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {isAudienceFilterEnabled && <AudienceFilter value={audience} onChange={selectAudience} />}
        {category && (
          <div className="min-w-0 flex-1 basis-40">
            <CategoryTypeFilters
              activeType={type}
              isNavigating={isNavigatingType}
              onSelectType={selectType}
            />
          </div>
        )}
        <ThriftOnlyToggle active={thriftOnly} onToggle={toggleThriftOnly} />
      </div>

      {showLoadingGrid ? (
        <ProductGridSkeleton className="mt-8" />
      ) : hasProductsLoadFailed && products.length === 0 ? (
        <ProductsLoadError onRetry={() => void retryLoadingProducts()} />
      ) : products.length === 0 ? (
        <ShopEmptyState
          audience={audience}
          thriftOnly={thriftOnly}
          onShowAll={clearThriftAndAudience}
        />
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
          {products.map((product, index) => (
            <ProductCard
              key={product.id}
              product={toExploreProduct(product)}
              trendingRank={showTrendingRanks ? TRENDING_RANKS[index] : undefined}
            />
          ))}
        </div>
      )}

      {hasNextPage && (
        <div ref={sentinelRef} className="mt-10 flex justify-center">
          <span className="text-xs text-muted-foreground">
            {isFetchingNextPage ? "Loading more…" : ""}
          </span>
        </div>
      )}
    </div>
  );
};
