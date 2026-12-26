import { ConfirmModal, FormBanner } from "@outfiqe/design-system";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";

import { type BrandProduct, PRODUCT_STATUS } from "../api/brandProductsSchemas";
import { useDeleteProduct } from "../hooks/useProductMutations";

type DeleteProductModalProps = {
  product: BrandProduct;
  onClose: () => void;
  onDeleted: () => void;
};

export const DeleteProductModal = ({ product, onClose, onDeleted }: DeleteProductModalProps) => {
  const { id, name, status } = product;
  const deleteProduct = useDeleteProduct(id);

  return (
    <ConfirmModal
      open
      title={`Delete ${name}?`}
      description="This can't be undone."
      confirmLabel="Delete"
      pendingLabel="Deleting…"
      destructive
      isPending={deleteProduct.isPending}
      onConfirm={() => deleteProduct.mutate(undefined, { onSuccess: onDeleted })}
      onCancel={onClose}
    >
      <p className="text-sm text-muted-foreground">
        {status === PRODUCT_STATUS.APPROVED
          ? "This product is live, so it disappears from the store immediately."
          : "It will be removed from your product list."}
      </p>
      {deleteProduct.isError && (
        <FormBanner>{getBrandActionErrorMessage(deleteProduct.error)}</FormBanner>
      )}
    </ConfirmModal>
  );
};
