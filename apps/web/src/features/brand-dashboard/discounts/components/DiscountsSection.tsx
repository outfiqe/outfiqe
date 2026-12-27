"use client";

import { BRAND_PAGE_COPY, BrandDiscountRow } from "@outfiqe/components";
import {
  Button,
  ConfirmModal,
  FormBanner,
  SearchInput,
  Skeleton,
  toast,
} from "@outfiqe/design-system";
import { useDebouncedSearch } from "@outfiqe/hooks";
import { useState } from "react";

import { brandPlatformComponents } from "@/shared/components/brandPlatformComponents";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import type { BrandProduct } from "../../products/api/brandProductsSchemas";
import { DiscountModal } from "../../products/components/DiscountModal";
import { useBrandProducts } from "../../products/hooks/useBrandProducts";
import { useRemoveProductDiscount } from "../../products/hooks/useProductDiscount";

const NO_PRODUCTS = 0;
const SKELETON_ROW_COUNT = 4;

export const DiscountsSection = () => {
  const { searchText, setSearchText, search } = useDebouncedSearch();
  const [productBeingPriced, setProductBeingPriced] = useState<BrandProduct | null>(null);
  const [productBeingRemoved, setProductBeingRemoved] = useState<BrandProduct | null>(null);
  const removeDiscount = useRemoveProductDiscount();
  const { data, isPending, isError, error, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useBrandProducts(search);
  const products = data?.pages.flatMap((page) => page.products) ?? [];

  const removeSale = () => {
    if (!productBeingRemoved) return;

    removeDiscount.mutate(productBeingRemoved.id, {
      onSuccess: () => toast.success("Discount removed"),
      onError: (removeError) => toast.error(getErrorMessage(removeError)),
      onSettled: () => setProductBeingRemoved(null),
    });
  };

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Discounts</h1>
      <p className="mt-1 text-sm text-muted-foreground">{BRAND_PAGE_COPY.DISCOUNTS}</p>

      <SearchInput
        value={searchText}
        onValueChange={setSearchText}
        placeholder="Search products"
        className="mt-6 max-w-md"
      />

      {isError && (
        <div className="mt-6">
          <FormBanner>{getErrorMessage(error)}</FormBanner>
        </div>
      )}

      {isPending && !isError && (
        <div role="status" aria-label="Loading products" className="mt-6 space-y-3">
          {Array.from({ length: SKELETON_ROW_COUNT }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      )}

      {!isPending && !isError && products.length === NO_PRODUCTS && (
        <p className="mt-6 rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          {search ? `No products match "${search}".` : "No products to put on sale yet."}
        </p>
      )}

      {products.length > NO_PRODUCTS && (
        <ul className="mt-6 space-y-3">
          {products.map((product) => (
            <li key={product.id}>
              <BrandDiscountRow
                {...brandPlatformComponents}
                product={product}
                href={`/products/${product.id}`}
                onEditSale={() => setProductBeingPriced(product)}
                onRemoveSale={() => setProductBeingRemoved(product)}
              />
            </li>
          ))}
        </ul>
      )}

      {hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
          >
            Load more
          </Button>
        </div>
      )}

      {productBeingPriced && (
        <DiscountModal
          key={productBeingPriced.id}
          product={productBeingPriced}
          onClose={() => setProductBeingPriced(null)}
        />
      )}
      <ConfirmModal
        open={productBeingRemoved !== null}
        title="Remove this sale?"
        description={`${productBeingRemoved?.name ?? "This product"} goes back to its list price right away.`}
        confirmLabel="Remove sale"
        cancelLabel="Keep it"
        destructive
        isPending={removeDiscount.isPending}
        onConfirm={removeSale}
        onCancel={() => setProductBeingRemoved(null)}
      />
    </div>
  );
};
