import {
  BrandProductImage,
  formatRupees,
  PRODUCT_STATUS_DESCRIPTION,
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Button, FilterChip, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { THRIFT_CONDITION_LABEL } from "@outfiqe/utils";
import { useState } from "react";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { productsApi } from "../api/productsApi";
import type { ProductStatusValue } from "../api/productsSchemas";
import { useInfiniteProducts } from "../hooks/useInfiniteProducts";
import { ProductDetailModal } from "./ProductDetailModal";

const TABS: ProductStatusValue[] = ["PENDING", "APPROVED", "REJECTED"];
const PRODUCTS_STATUS_FILTER = oneOfFilter<ProductStatusValue>(TABS, "PENDING");
const THRIFT_FILTER_VALUES = ["all", "true"] as const;
type ThriftFilterValue = (typeof THRIFT_FILTER_VALUES)[number];
const PRODUCTS_THRIFT_FILTER = oneOfFilter<ThriftFilterValue>(THRIFT_FILTER_VALUES, "all");

const PRODUCT_NOUN = { singular: "product", plural: "products" };
const ROW_IMAGE_SIZES = "56px";
const STATUS_FILTER_OPTIONS = TABS.map((status) => ({
  value: status,
  label: PRODUCT_STATUS_DESCRIPTION[status].label,
}));
const EMPTY_MESSAGE: Record<ProductStatusValue, string> = {
  PENDING: "No products waiting for review.",
  APPROVED: "No live products yet.",
  REJECTED: "No products have been turned down.",
};

export const ProductsPage = () => {
  const { canUse } = usePlatformPermissions();
  const canReviewProducts = canUse(PLATFORM_MANAGE_PERMISSION.CATALOG);
  const [tab, setTab] = useSearchFilter("status", PRODUCTS_STATUS_FILTER);
  const [thriftFilter, setThriftFilter] = useSearchFilter("thrift", PRODUCTS_THRIFT_FILTER);
  const [detailProductId, setDetailProductId] = useState<string | null>(null);

  const {
    data: productsQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteProducts(tab, thriftFilter === "true" ? true : undefined);
  const products = productsQuery?.pages.flatMap((page) => page.products) ?? [];
  const detailProduct = detailProductId
    ? (products.find((product) => product.id === detailProductId) ?? null)
    : null;

  const approve = useApiMutation({
    successMessage: "Product approved.",
    mutationFn: (id: string) => productsApi.approve(id),
    invalidateKeys: [["products"]],
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const reject = useApiMutation({
    successMessage: "Product rejected.",
    mutationFn: (id: string) => productsApi.reject(id),
    invalidateKeys: [["products"]],
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Products</h1>

      <RecordToolbar>
        <RecordFilterChips
          label="Filter by status"
          options={STATUS_FILTER_OPTIONS}
          value={tab}
          onChange={setTab}
        />
        <FilterChip
          isSelected={thriftFilter === "true"}
          onClick={() => setThriftFilter(thriftFilter === "true" ? "all" : "true")}
        >
          Thrift
        </FilterChip>
      </RecordToolbar>

      <RecordList
        label="Products"
        noun={PRODUCT_NOUN}
        records={products}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load products." : null}
        onRetry={() => void refetch()}
        emptyMessage={EMPTY_MESSAGE[tab]}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        hasMedia
        renderRecord={({
          id,
          imageUrl,
          name,
          status,
          lowStock,
          brand,
          price,
          productType,
          categories,
          isThrift,
          thriftConditionRating,
          thriftConditionNotes,
        }) => (
          <RecordRow
            onOpen={() => setDetailProductId(id)}
            openLabel={`View ${name}`}
            media={
              <BrandProductImage
                ImageComponent={brandPlatformComponents.ImageComponent}
                src={imageUrl}
                sizes={ROW_IMAGE_SIZES}
                className="aspect-3/4 w-14 rounded-lg"
              />
            }
            title={name}
            details={
              <>
                <span className="block">
                  {brand.name} · {formatRupees(price)}
                </span>
                <span className="block">{[productType.label, ...categories].join(" · ")}</span>
                {isThrift && (
                  <span className="block font-medium text-thrift-strong">
                    {thriftConditionRating
                      ? `Thrift · ${THRIFT_CONDITION_LABEL[thriftConditionRating]}`
                      : "Thrift"}
                  </span>
                )}
                {isThrift && thriftConditionNotes && (
                  <span className="block">Condition notes: {thriftConditionNotes}</span>
                )}
              </>
            }
            trailing={
              <>
                <StatusBadge {...PRODUCT_STATUS_DESCRIPTION[status]} />
                {lowStock && <StatusBadge label="Low stock" tone="negative" />}
              </>
            }
            actions={
              canReviewProducts &&
              status === "PENDING" && (
                <>
                  <Button
                    size="sm"
                    onClick={() => approve.mutate(id)}
                    disabled={approve.isPending || reject.isPending}
                    isLoading={approve.isPending && approve.variables === id}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => reject.mutate(id)}
                    disabled={approve.isPending || reject.isPending}
                    isLoading={reject.isPending && reject.variables === id}
                  >
                    Reject
                  </Button>
                </>
              )
            }
          />
        )}
      />

      {detailProduct && (
        <ProductDetailModal
          product={detailProduct}
          onClose={() => setDetailProductId(null)}
          onApprove={() => approve.mutate(detailProduct.id)}
          onReject={() => reject.mutate(detailProduct.id)}
          isMutating={approve.isPending || reject.isPending}
          canReview={canReviewProducts}
        />
      )}
    </div>
  );
};
