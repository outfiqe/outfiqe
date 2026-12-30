import { BRAND_PRODUCT_GRID_CLASS_NAME, BrandProductCard } from "@outfiqe/components";
import { Button, FormBanner, SearchInput, Skeleton } from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import { useBrandProductActions } from "../hooks/useBrandProductActions";
import { useBrandProducts } from "../hooks/useBrandProducts";
import { useProductUploadReadiness } from "../hooks/useProductUploadReadiness";
import { BrandProductActionModals } from "./BrandProductActionModals";
import { NewProductModal } from "./NewProductModal";
import { ProductAudienceReminder } from "./ProductAudienceReminder";
import { ProductUploadNotices } from "./ProductUploadNotices";

const SEARCH_DEBOUNCE_MS = 300;
const SINGLE_PRODUCT_COUNT = 1;
const CARD_SKELETON_COUNT = 8;

const describeListedCount = (loadedCount: number, hasMoreProducts: boolean): string => {
  if (hasMoreProducts) return `Showing the first ${loadedCount} products`;
  return `${loadedCount} product${loadedCount === SINGLE_PRODUCT_COUNT ? "" : "s"} listed`;
};

const ProductGridSkeleton = () => (
  <div role="status" aria-label="Loading products" className={BRAND_PRODUCT_GRID_CLASS_NAME}>
    {Array.from({ length: CARD_SKELETON_COUNT }, (_unused, cardIndex) => (
      <Skeleton key={cardIndex} className="aspect-3/4 w-full rounded-2xl" />
    ))}
  </div>
);

const BrandProductsPageContent = () => {
  const [searchText, setSearchText] = useState("");
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const search = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS).trim();
  const { can, getBlockedReason } = useBrandWorkspaceAccess();
  const canCreateProducts = can(BRAND_PERMISSION.PRODUCTS_CREATE);
  const uploadReadiness = useProductUploadReadiness();
  const { productAction, closeAction, buildActions, isMissingSizeChart } = useBrandProductActions();
  const { data, isLoading, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandProducts(search);
  const products = data?.pages.flatMap((page) => page.products) ?? [];

  return (
    <div>
      <CrmPageHeader
        title="Products"
        description="Your catalogue. Add products, edit details and photos, and keep stock up to date."
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/brand/size-standards">Size standards</Link>
            </Button>
            <Button
              disabledReason={getBlockedReason(BRAND_PERMISSION.PRODUCTS_CREATE)}
              disabled={uploadReadiness.isUploadBlocked}
              onClick={() => setIsAddingProduct(true)}
            >
              <Plus className="size-4" aria-hidden />
              Add product
            </Button>
          </>
        }
      />

      <ProductUploadNotices {...uploadReadiness} />
      <ProductAudienceReminder
        labellingBlockedReason={getBlockedReason(BRAND_PERMISSION.PRODUCTS_EDIT)}
      />

      <SearchInput
        value={searchText}
        onValueChange={setSearchText}
        placeholder="Search products"
        className="mt-5 max-w-sm"
      />

      <div className="mt-6">
        {error && (
          <div className="space-y-2">
            <FormBanner>{getErrorMessage(error)}</FormBanner>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        )}
        {data && !error && (
          <p className="mb-3 text-sm text-muted-foreground">
            {describeListedCount(products.length, hasNextPage)}
          </p>
        )}
        {isLoading && <ProductGridSkeleton />}
        {data && !error && products.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {search
              ? `No products match "${search}".`
              : `No products yet.${canCreateProducts ? " Add your first one with Add product." : ""}`}
          </p>
        )}
        {!error && products.length > 0 && (
          <ul aria-label="Products" className={BRAND_PRODUCT_GRID_CLASS_NAME}>
            {products.map((product) => (
              <li key={product.id}>
                <BrandProductCard
                  {...brandPlatformComponents}
                  product={product}
                  href={`/brand/products/${product.id}`}
                  isMissingSizeChart={isMissingSizeChart(product)}
                  actions={buildActions(product)}
                />
              </li>
            ))}
          </ul>
        )}
        {hasNextPage && (
          <Button
            variant="outline"
            className="mx-auto mt-4"
            isLoading={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            Load more
          </Button>
        )}
      </div>

      {isAddingProduct && <NewProductModal onClose={() => setIsAddingProduct(false)} />}
      <BrandProductActionModals productAction={productAction} onClose={closeAction} />
    </div>
  );
};

export const BrandProductsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.PRODUCTS_VIEW}>
    <BrandProductsPageContent />
  </BrandPermissionGate>
);
