"use client";

import { BRAND_PRODUCT_GRID_CLASS_NAME, BrandProductCard } from "@outfiqe/components";
import { Button, SearchInput, Skeleton } from "@outfiqe/design-system";
import { useDebouncedSearch } from "@outfiqe/hooks";
import { findBusinessDetailsGap } from "@outfiqe/utils";
import { Plus, Ruler } from "lucide-react";
import { useState } from "react";

import { useBrandComplianceOverview } from "@/features/brand-compliance/hooks/useBrandCompliance";
import { brandPlatformComponents } from "@/shared/components/brandPlatformComponents";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import { PickupAddressRequiredBanner } from "../../pickups/components/PickupAddressRequiredBanner";
import { useCanUploadProducts } from "../../pickups/hooks/useCanUploadProducts";
import { useBrandProductActions } from "../hooks/useBrandProductActions";
import { useBrandProducts } from "../hooks/useBrandProducts";
import { BrandProductActionModals } from "./BrandProductActionModals";
import { BusinessDetailsRequiredNotice } from "./BusinessDetailsRequiredNotice";
import { ProductAudienceReminder } from "./ProductAudienceReminder";
import { ProductModal } from "./ProductModal";
import { SizeStandardsModal } from "./SizeStandardsModal";

const SKELETON_CARD_COUNT = 4;

export const ProductsSection = () => {
  const [modalOpen, setModalOpen] = useState(false);
  const [isSizeStandardsOpen, setIsSizeStandardsOpen] = useState(false);
  const { activeAction, closeAction, actionsFor, isMissingSizeChart } = useBrandProductActions();
  const { searchText, setSearchText, search } = useDebouncedSearch();
  const products = useBrandProducts(search);
  const { canUploadProducts, needsCoveredPickupLocation } = useCanUploadProducts();
  const { data: complianceOverview } = useBrandComplianceOverview();
  const businessDetailsGap = findBusinessDetailsGap(complianceOverview);
  const canAddProduct = canUploadProducts && !businessDetailsGap;
  const {
    data,
    isPending,
    isError,
    error,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = products;
  const brandProducts = data?.pages.flatMap((page) => page.products) ?? [];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Your products</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {brandProducts.length} product{brandProducts.length === 1 ? "" : "s"} listed
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setIsSizeStandardsOpen(true)}>
            <Ruler className="size-4" />
            Size standards
          </Button>
          <Button onClick={() => setModalOpen(true)} disabled={!canAddProduct}>
            <Plus className="size-4" />
            Add product
          </Button>
        </div>
      </div>

      {businessDetailsGap && <BusinessDetailsRequiredNotice gap={businessDetailsGap} />}
      {needsCoveredPickupLocation && <PickupAddressRequiredBanner />}
      <ProductAudienceReminder />

      {isPending && (
        <div className={`mt-6 ${BRAND_PRODUCT_GRID_CLASS_NAME}`}>
          {Array.from({ length: SKELETON_CARD_COUNT }).map((_, index) => (
            <Skeleton key={index} className="aspect-square rounded-2xl" />
          ))}
        </div>
      )}

      {isError && (
        <div className="mt-6 rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Couldn&apos;t load your products. {getErrorMessage(error)}
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {!isPending && !isError && brandProducts.length === 0 && (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground">
            {search
              ? "No products match this search."
              : "Nothing listed yet — add your first piece."}
          </p>
          {!search && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setModalOpen(true)}
              disabled={!canAddProduct}
            >
              Add a product
            </Button>
          )}
        </div>
      )}

      <SearchInput
        value={searchText}
        onValueChange={setSearchText}
        placeholder="Search your products"
        className="mt-6 max-w-md"
      />

      {brandProducts.length > 0 && (
        <div className={`mt-6 ${BRAND_PRODUCT_GRID_CLASS_NAME}`}>
          {brandProducts.map((product) => (
            <BrandProductCard
              key={product.id}
              {...brandPlatformComponents}
              product={product}
              href={`/products/${product.id}`}
              isMissingSizeChart={isMissingSizeChart(product)}
              actions={actionsFor(product)}
            />
          ))}
        </div>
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

      <ProductModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <SizeStandardsModal
        open={isSizeStandardsOpen}
        onClose={() => setIsSizeStandardsOpen(false)}
      />
      <BrandProductActionModals activeAction={activeAction} onClose={closeAction} />
    </div>
  );
};
