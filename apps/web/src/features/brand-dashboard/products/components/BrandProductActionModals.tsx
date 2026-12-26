"use client";

import { ConfirmModal, toast } from "@outfiqe/design-system";

import { getErrorMessage } from "@/shared/lib/errorMessages";

import type { ActiveBrandProductAction } from "../hooks/useBrandProductActions";
import { useDeleteProduct } from "../hooks/useDeleteProduct";
import { DiscountModal } from "./DiscountModal";
import { EditProductModal } from "./EditProductModal";
import { SizeChartModal } from "./SizeChartModal";
import { StockModal } from "./StockModal";

type BrandProductActionModalsProps = {
  activeAction: ActiveBrandProductAction | null;
  onClose: () => void;
  onDeleted?: () => void;
};

export const BrandProductActionModals = ({
  activeAction,
  onClose,
  onDeleted,
}: BrandProductActionModalsProps) => {
  const deleteProduct = useDeleteProduct();
  const { kind, product } = activeAction ?? { kind: null, product: null };

  const confirmDelete = () => {
    if (!product) return;

    deleteProduct.mutate(product.id, {
      onSuccess: () => {
        onClose();
        toast.success("Product deleted");
        onDeleted?.();
      },
      onError: (error) => toast.error(getErrorMessage(error)),
    });
  };

  return (
    <>
      <EditProductModal product={kind === "edit" ? product : null} onClose={onClose} />
      <StockModal product={kind === "stock" ? product : null} onClose={onClose} />
      {kind === "discount" && product && (
        <DiscountModal key={product.id} product={product} onClose={onClose} />
      )}
      {kind === "sizeChart" && product && <SizeChartModal product={product} onClose={onClose} />}

      <ConfirmModal
        open={kind === "delete"}
        title="Delete this product?"
        description="This can't be undone."
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        destructive
        isPending={deleteProduct.isPending}
        onConfirm={confirmDelete}
        onCancel={onClose}
      >
        <p className="text-sm text-muted-foreground">
          {product?.status === "APPROVED"
            ? "This product is live. It will disappear from the store immediately."
            : "It will be removed from your product list."}
        </p>
      </ConfirmModal>
    </>
  );
};
