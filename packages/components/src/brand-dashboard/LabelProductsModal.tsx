import { Button, Checkbox, FormBanner, Modal, Skeleton } from "@outfiqe/design-system";
import {
  PRODUCT_AUDIENCE_LABEL,
  PRODUCT_AUDIENCE_VALUES,
  type ProductAudience,
} from "@outfiqe/utils";
import { useState } from "react";

import type { BrandPlatformComponents, BrandProductCardProduct } from "./brandDashboard.types";
import { BrandProductImage } from "./BrandProductImage";

export const MAX_PRODUCTS_LABELLED_AT_ONCE = 50;

const ROW_IMAGE_SIZES = "48px";
const SKELETON_ROW_COUNT = 4;

type LabelProductsModalProps = Pick<BrandPlatformComponents, "ImageComponent"> & {
  products: Pick<BrandProductCardProduct, "id" | "name" | "imageUrl">[];
  isLoading: boolean;
  loadErrorMessage: string | null;
  onRetry: () => void;
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  savingAudience: ProductAudience | null;
  saveErrorMessage: string | null;
  onLabel: (productIds: string[], audience: ProductAudience) => void;
  onClose: () => void;
};

export const LabelProductsModal = ({
  ImageComponent,
  products,
  isLoading,
  loadErrorMessage,
  onRetry,
  hasMore,
  isLoadingMore,
  onLoadMore,
  savingAudience,
  saveErrorMessage,
  onLabel,
  onClose,
}: LabelProductsModalProps) => {
  const [tickedProductIds, setTickedProductIds] = useState<string[]>([]);
  const selectableProductIds = products.map(({ id }) => id).slice(0, MAX_PRODUCTS_LABELLED_AT_ONCE);
  const selectedProductIds = products
    .map(({ id }) => id)
    .filter((productId) => tickedProductIds.includes(productId));
  const selectedCount = selectedProductIds.length;
  const isSaving = savingAudience !== null;
  const isSelectionFull = selectedCount >= MAX_PRODUCTS_LABELLED_AT_ONCE;
  const areAllSelected = selectedCount > 0 && selectedCount >= selectableProductIds.length;
  const hasProducts = products.length > 0;

  const toggleProduct = (productId: string) =>
    setTickedProductIds(
      selectedProductIds.includes(productId)
        ? selectedProductIds.filter((selectedId) => selectedId !== productId)
        : [...selectedProductIds, productId],
    );

  return (
    <Modal
      open
      onClose={onClose}
      title="Who are these products for?"
      description="Tick products that share the same answer, then choose it below."
      className="sm:max-w-xl"
      footer={
        hasProducts ? (
          <div className="space-y-2">
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {selectedCount > 0 ? `Mark ${selectedCount} selected as` : "Tick a product first"}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {PRODUCT_AUDIENCE_VALUES.map((audience) => (
                <Button
                  key={audience}
                  variant="outline"
                  disabled={selectedCount === 0 || isSaving}
                  isLoading={savingAudience === audience}
                  onClick={() => onLabel(selectedProductIds, audience)}
                >
                  {PRODUCT_AUDIENCE_LABEL[audience]}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex justify-end">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        )
      }
    >
      {saveErrorMessage && <FormBanner>{saveErrorMessage}</FormBanner>}
      {isLoading && (
        <div role="status" aria-label="Loading products" className="space-y-2">
          {Array.from({ length: SKELETON_ROW_COUNT }, (_unused, rowIndex) => (
            <Skeleton key={rowIndex} className="h-16 w-full" />
          ))}
        </div>
      )}
      {loadErrorMessage && (
        <div className="space-y-2">
          <FormBanner>{loadErrorMessage}</FormBanner>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
      {!isLoading && !loadErrorMessage && !hasProducts && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          All done. Every product says who it&apos;s for.
        </p>
      )}
      {hasProducts && (
        <>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 text-sm font-medium text-foreground">
            <Checkbox
              checked={areAllSelected}
              disabled={isSaving}
              onChange={() => setTickedProductIds(areAllSelected ? [] : selectableProductIds)}
            />
            Select all shown
          </label>
          <ul aria-label="Products without a label" className="divide-y divide-border">
            {products.map(({ id, name, imageUrl }) => {
              const isSelected = selectedProductIds.includes(id);
              return (
                <li key={id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-muted/60">
                    <Checkbox
                      checked={isSelected}
                      disabled={isSaving || (isSelectionFull && !isSelected)}
                      onChange={() => toggleProduct(id)}
                    />
                    <BrandProductImage
                      ImageComponent={ImageComponent}
                      src={imageUrl}
                      sizes={ROW_IMAGE_SIZES}
                      className="aspect-3/4 w-12 rounded-lg"
                    />
                    <span className="min-w-0 break-words text-sm text-foreground">{name}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          {isSelectionFull && (
            <p className="mt-2 text-xs text-muted-foreground">
              You can label {MAX_PRODUCTS_LABELLED_AT_ONCE} products at a time.
            </p>
          )}
          {hasMore && (
            <Button
              variant="outline"
              size="sm"
              className="mx-auto mt-3"
              isLoading={isLoadingMore}
              onClick={onLoadMore}
            >
              Load more
            </Button>
          )}
        </>
      )}
    </Modal>
  );
};
