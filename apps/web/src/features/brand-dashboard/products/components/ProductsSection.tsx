"use client";

import {
  Badge,
  Button,
  ConfirmModal,
  Modal,
  SearchInput,
  Skeleton,
  toast,
} from "@outfiqe/design-system";
import { Plus, Ruler } from "lucide-react";
import { useState } from "react";

import { useBrandComplianceOverview } from "@/features/brand-compliance/hooks/useBrandCompliance";
import { useAssignableProductTypes } from "@/features/products/hooks/useProductTypes";
import { AppImage } from "@/shared/components/AppImage";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import type { BrandProduct } from "../api/brandProductsSchemas";

const BRAND_PRODUCT_TILE_SIZES = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw";
import { useDebouncedSearch } from "@outfiqe/hooks";

import { PickupAddressRequiredBanner } from "../../pickups/components/PickupAddressRequiredBanner";
import { useCanUploadProducts } from "../../pickups/hooks/useCanUploadProducts";
import { useBrandProducts } from "../hooks/useBrandProducts";
import { useDeleteProduct } from "../hooks/useDeleteProduct";
import { findBusinessDetailsGap } from "../utils/businessDetails";
import { BusinessDetailsRequiredNotice } from "./BusinessDetailsRequiredNotice";
import { DiscountModal } from "./DiscountModal";
import { EditProductModal } from "./EditProductModal";
import { ProductActionsMenu } from "./ProductActionsMenu";
import { ProductModal } from "./ProductModal";
import { SizeChartModal } from "./SizeChartModal";
import { SizeStandardsModal } from "./SizeStandardsModal";
import { StockModal } from "./StockModal";

const STATUS_LABEL: Record<BrandProduct["status"], string> = {
  PENDING: "In review",
  APPROVED: "Live",
  REJECTED: "Not approved",
};

const STATUS_CLASS: Record<BrandProduct["status"], string> = {
  PENDING: "bg-muted text-foreground",
  APPROVED: "bg-primary/10 text-primary-strong",
  REJECTED: "bg-destructive/10 text-destructive",
};

const isMissingSizeChart = ({ isThrift, sizes }: BrandProduct): boolean =>
  !isThrift && sizes.some(({ fitRange }) => fitRange === null);

export const ProductsSection = () => {
  const [modalOpen, setModalOpen] = useState(false);
  const [isSizeStandardsOpen, setIsSizeStandardsOpen] = useState(false);
  const [sizeChartProduct, setSizeChartProduct] = useState<BrandProduct | null>(null);
  const productTypes = useAssignableProductTypes();
  const fitTypeSlugs = new Set(
    productTypes.data?.flatMap(({ slug, supportsFitRanges }) => (supportsFitRanges ? [slug] : [])),
  );
  const [editingProduct, setEditingProduct] = useState<BrandProduct | null>(null);
  const [stockProduct, setStockProduct] = useState<BrandProduct | null>(null);
  const [discountProduct, setDiscountProduct] = useState<BrandProduct | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<BrandProduct | null>(null);
  const { searchText, setSearchText, search } = useDebouncedSearch();
  const products = useBrandProducts(search);
  const deleteProduct = useDeleteProduct();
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

  const confirmDelete = () => {
    if (!deletingProduct) return;

    deleteProduct.mutate(deletingProduct.id, {
      onSuccess: () => {
        setDeletingProduct(null);
        toast.success("Product deleted");
      },
      onError: (error) => toast.error(getErrorMessage(error)),
    });
  };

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

      {isPending && (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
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
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {brandProducts.map((product) => {
            const { id, imageUrl, name, price, status, type } = product;
            const takesSizeChart = fitTypeSlugs.has(type);

            return (
              <div
                key={id}
                className="overflow-hidden rounded-2xl border border-border transition-colors hover:border-foreground/30"
              >
                <div className="relative aspect-square w-full overflow-hidden bg-muted">
                  {imageUrl && (
                    <AppImage src={imageUrl} alt="" fill sizes={BRAND_PRODUCT_TILE_SIZES} />
                  )}
                  <ProductActionsMenu
                    onEdit={() => setEditingProduct(product)}
                    onManageStock={() => setStockProduct(product)}
                    onManageDiscount={() => setDiscountProduct(product)}
                    onEditSizeChart={
                      takesSizeChart ? () => setSizeChartProduct(product) : undefined
                    }
                    onDelete={() => setDeletingProduct(product)}
                    className="absolute right-2 top-2"
                  />
                </div>
                <div className="p-3">
                  <p className="truncate text-sm font-semibold text-foreground">{name}</p>
                  {product.activeDiscount ? (
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <p className="text-xs font-semibold text-primary-strong">
                        Rs. {product.effectivePrice.toLocaleString()}
                      </p>
                      <p className="text-xs text-muted-foreground line-through">
                        Rs. {price.toLocaleString()}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Rs. {price.toLocaleString()}
                    </p>
                  )}
                  <span
                    className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_CLASS[status]}`}
                  >
                    {STATUS_LABEL[status]}
                  </span>
                  {takesSizeChart && isMissingSizeChart(product) && (
                    <Badge tone="neutral" showDot={false} className="ml-1.5 mt-2">
                      Add size chart
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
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
      <EditProductModal product={editingProduct} onClose={() => setEditingProduct(null)} />
      <StockModal product={stockProduct} onClose={() => setStockProduct(null)} />
      <DiscountModal product={discountProduct} onClose={() => setDiscountProduct(null)} />
      <SizeStandardsModal
        open={isSizeStandardsOpen}
        onClose={() => setIsSizeStandardsOpen(false)}
      />
      {sizeChartProduct && (
        <SizeChartModal product={sizeChartProduct} onClose={() => setSizeChartProduct(null)} />
      )}

      <ConfirmModal
        open={deletingProduct !== null}
        title="Delete this product?"
        description="This can't be undone."
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        destructive
        isPending={deleteProduct.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeletingProduct(null)}
      >
        <p className="text-sm text-muted-foreground">
          {deletingProduct?.status === "APPROVED"
            ? "This product is live — it will disappear from the store immediately."
            : "It will be removed from your product list."}
        </p>
      </ConfirmModal>
    </div>
  );
};
