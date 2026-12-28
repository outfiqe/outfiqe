import { BRAND_PAGE_COPY, BrandDiscountRow } from "@outfiqe/components";
import { Button, ConfirmModal, FormBanner, SearchInput, Skeleton } from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { useState } from "react";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import type { BrandProduct } from "@/features/brand-products/api/brandProductsSchemas";
import { useBrandProducts } from "@/features/brand-products/hooks/useBrandProducts";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import { useRemoveDiscount } from "../hooks/useDiscountMutations";
import { DiscountFormModal } from "./DiscountFormModal";

const SEARCH_DEBOUNCE_MS = 300;
const ROW_SKELETON_COUNT = 4;

const BrandDiscountsPageContent = () => {
  const [searchText, setSearchText] = useState("");
  const [productBeingPriced, setProductBeingPriced] = useState<BrandProduct | null>(null);
  const [productBeingRemoved, setProductBeingRemoved] = useState<BrandProduct | null>(null);
  const search = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS).trim();
  const { can } = useBrandWorkspaceAccess();
  const canViewProducts = can(BRAND_PERMISSION.PRODUCTS_VIEW);
  const removeDiscount = useRemoveDiscount();
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandProducts(search, canViewProducts);
  const products = data?.pages.flatMap((page) => page.products) ?? [];

  return (
    <div>
      <CrmPageHeader title="Discounts" description={BRAND_PAGE_COPY.DISCOUNTS} />

      {canViewProducts ? (
        <>
          <SearchInput
            value={searchText}
            onValueChange={setSearchText}
            placeholder="Search products"
            className="mt-5 max-w-sm"
          />

          <div className="mt-6 space-y-3">
            {removeDiscount.isError && (
              <FormBanner>{getBrandActionErrorMessage(removeDiscount.error)}</FormBanner>
            )}
            {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
            {isLoading && (
              <div role="status" aria-label="Loading products" className="space-y-3">
                {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
                  <Skeleton key={rowIndex} className="h-28 w-full rounded-2xl" />
                ))}
              </div>
            )}
            {data && !error && products.length === 0 && (
              <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                {search ? `No products match "${search}".` : "No products to put on sale yet."}
              </p>
            )}
            {!error && products.length > 0 && (
              <ul aria-label="Product discounts" className="space-y-3">
                {products.map((product) => (
                  <li key={product.id}>
                    <BrandDiscountRow
                      {...brandPlatformComponents}
                      product={product}
                      href={`/brand/products/${product.id}`}
                      onEditSale={() => setProductBeingPriced(product)}
                      onRemoveSale={() => setProductBeingRemoved(product)}
                    />
                  </li>
                ))}
              </ul>
            )}
            {hasNextPage && (
              <Button
                variant="outline"
                className="mx-auto"
                isLoading={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
              >
                Load more
              </Button>
            )}
          </div>
        </>
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">
          Your role can change prices but can&apos;t see the product list, so there is nothing to
          show here. Ask the workspace owner to add &quot;view products&quot; to your role.
        </p>
      )}

      {productBeingPriced && (
        <DiscountFormModal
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
        onConfirm={() => {
          if (!productBeingRemoved) return;
          removeDiscount.mutate(productBeingRemoved.id, {
            onSettled: () => setProductBeingRemoved(null),
          });
        }}
        onCancel={() => setProductBeingRemoved(null)}
      />
    </div>
  );
};

export const BrandDiscountsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.PRICES_MANAGE}>
    <BrandDiscountsPageContent />
  </BrandPermissionGate>
);
