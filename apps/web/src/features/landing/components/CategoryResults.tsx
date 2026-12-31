"use client";

import { Skeleton } from "@outfiqe/design-system";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { ProductGridSkeleton } from "@/components/ProductGridSkeleton";
import { useAuth } from "@/features/auth/context/AuthContext";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { toExploreProduct } from "@/features/products/api/toExploreProduct";
import { ProductsLoadError } from "@/features/products/components/ProductsLoadError";
import { useInfiniteProducts } from "@/features/products/hooks/useInfiniteProducts";
import {
  ALL_AUDIENCES,
  type AudienceChoice,
  AudienceFilter,
} from "@/shared/components/AudienceFilter";
import { ALL_TYPE_ID, CategoryTypeFilters } from "@/shared/components/CategoryTypeFilters";
import { useAudienceChoice } from "@/shared/hooks/useAudienceChoice";
import { usePendingSelection } from "@/shared/hooks/usePendingSelection";
import { formatResultCount } from "@/shared/lib/formatCount";
import { SECTION_VIEW_ALL_LINK_CLASS_NAME } from "@/shared/lib/tapTarget";

import { TASTE_RESULTS_COUNT } from "../constants/tasteLayout";
import { useCategorySelection } from "../context/CategorySelectionContext";
import { resolveDisplayCategories } from "../utils/resolveTasteCategories";
import { TASTE_RESULTS_SECTION_ID } from "../utils/scrollToTasteResults";
import { toTasteFilterQuery } from "../utils/tasteFilterQuery";
import { ProductCard } from "./ProductCard";
import { TasteResultsEmptyState } from "./TasteResultsEmptyState";

const NO_RESULTS = 0;

export const CategoryResults = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthResolved } = useAuth();
  const categorySlug = searchParams.get("category");
  const activeType = searchParams.get("type") ?? ALL_TYPE_ID;

  const { pendingCategorySlug, storedTasteSlugs } = useCategorySelection();
  const { pendingValue: pendingType, markPending: markTypePending } =
    usePendingSelection<string>(activeType);
  const {
    isAudienceFilterEnabled,
    isAudienceUndecided,
    audience,
    isNavigatingAudience,
    markAudiencePending,
  } = useAudienceChoice();

  const categories = useCategories();
  const displayCategories = resolveDisplayCategories(
    categories.data ?? [],
    storedTasteSlugs,
    categorySlug,
  );
  const category = categories.data?.find((c) => c.slug === categorySlug) ?? displayCategories[0];

  const isNavigatingCategory = pendingCategorySlug !== null;
  const isNavigatingType = pendingType !== null;
  const effectiveActiveType = pendingType ?? activeType;

  const {
    data: productPages,
    isError: hasProductsLoadFailed,
    isLoading,
    refetch: retryLoadingProducts,
  } = useInfiniteProducts({
    category: category?.slug,
    type: effectiveActiveType === ALL_TYPE_ID ? undefined : effectiveActiveType,
    audience: audience === ALL_AUDIENCES ? undefined : audience,
    enabled: isAuthResolved && Boolean(category) && !isNavigatingCategory && !isAudienceUndecided,
  });

  if (categories.isLoading || !isAuthResolved) {
    return <ProductGridSkeleton className="mt-8 px-6 lg:px-10" />;
  }

  if (!category) {
    return null;
  }

  const displayCategory = pendingCategorySlug
    ? (categories.data?.find((c) => c.slug === pendingCategorySlug) ?? category)
    : category;
  const { name, slug } = displayCategory;

  const applyFilters = (typeId: string, chosenAudience: AudienceChoice) => {
    if (typeId !== effectiveActiveType) markTypePending(typeId);
    if (chosenAudience !== audience) markAudiencePending(chosenAudience);
    const query = toTasteFilterQuery({ categorySlug: slug, typeId, audience: chosenAudience });
    router.replace(`/?${query}`, { scroll: false });
  };

  const showLoadingGrid =
    isLoading ||
    isNavigatingCategory ||
    isNavigatingType ||
    isNavigatingAudience ||
    isAudienceUndecided;
  const loadedPage = productPages?.pages[0];
  const products = loadedPage?.products.slice(0, TASTE_RESULTS_COUNT) ?? [];
  const firstPage = isNavigatingCategory ? undefined : loadedPage;
  const hasResults = !showLoadingGrid && products.length > NO_RESULTS;

  return (
    <section
      id={TASTE_RESULTS_SECTION_ID}
      className="scroll-mt-(--site-header-height) px-6 pb-10 pt-2 sm:pb-14 sm:pt-3 lg:px-10"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-foreground sm:text-3xl">
            {name}
          </h2>
          {firstPage ? (
            <p className="mt-1 min-h-5 text-sm text-muted-foreground">
              {formatResultCount(firstPage.total, firstPage.brandCount)}
            </p>
          ) : (
            <Skeleton className="mt-2 h-4 w-40" />
          )}
        </div>

        {hasResults && (
          <Link
            href={`/shop?${toTasteFilterQuery({ categorySlug: slug, typeId: effectiveActiveType, audience })}`}
            className={SECTION_VIEW_ALL_LINK_CLASS_NAME}
          >
            View all
            <ArrowRight className="size-4" />
          </Link>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {isAudienceFilterEnabled && (
          <AudienceFilter
            value={audience}
            onChange={(chosenAudience) => applyFilters(effectiveActiveType, chosenAudience)}
          />
        )}
        <div className="min-w-0 flex-1 basis-40">
          <CategoryTypeFilters
            activeType={effectiveActiveType}
            isNavigating={isNavigatingType}
            onSelectType={(typeId) => applyFilters(typeId, audience)}
          />
        </div>
      </div>

      {showLoadingGrid ? (
        <ProductGridSkeleton className="mt-8" />
      ) : hasProductsLoadFailed && products.length === 0 ? (
        <ProductsLoadError onRetry={() => void retryLoadingProducts()} />
      ) : products.length === 0 ? (
        <TasteResultsEmptyState
          categoryName={name}
          hasTypeFilter={effectiveActiveType !== ALL_TYPE_ID}
          audience={audience}
          onShowAll={() => applyFilters(ALL_TYPE_ID, ALL_AUDIENCES)}
        />
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
          {products.map((product) => (
            <ProductCard key={product.id} product={toExploreProduct(product)} />
          ))}
        </div>
      )}
    </section>
  );
};
