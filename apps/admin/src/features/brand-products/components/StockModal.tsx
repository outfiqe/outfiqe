import { Button, FormBanner, Input, Label, Modal } from "@outfiqe/design-system";
import { useState } from "react";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";

import type { BrandProduct } from "../api/brandProductsSchemas";
import { PRODUCT_STOCK_MAX } from "../constants/brandProducts.constants";
import { useAdjustStock } from "../hooks/useProductMutations";
import { buildStockAdjustments } from "../utils/productEdit.utils";

const NO_ADJUSTMENTS = 0;
const MINIMUM_STOCK = 0;

type StockModalProps = {
  product: BrandProduct;
  onClose: () => void;
};

export const StockModal = ({ product, onClose }: StockModalProps) => {
  const adjustStock = useAdjustStock(product.id);
  const [editedStockBySizeId, setEditedStockBySizeId] = useState<Record<string, number>>({});
  const adjustments = buildStockAdjustments(product.sizes, editedStockBySizeId);

  const changeStock = (sizeId: string, stockText: string) => {
    const stock = Number(stockText);
    if (!Number.isInteger(stock)) return;
    setEditedStockBySizeId((current) => ({ ...current, [sizeId]: stock }));
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Adjust stock"
      description={product.name}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={adjustments.length === NO_ADJUSTMENTS}
            isLoading={adjustStock.isPending}
            onClick={() => adjustStock.mutate(adjustments, { onSuccess: onClose })}
          >
            Save stock
          </Button>
        </div>
      }
    >
      {adjustStock.isError && (
        <FormBanner>{getBrandActionErrorMessage(adjustStock.error)}</FormBanner>
      )}
      <ul className="space-y-3">
        {product.sizes.map(({ id, label, stock }) => (
          <li key={id} className="flex items-center justify-between gap-3">
            <Label htmlFor={`stock-${id}`} className="mb-0">
              Size {label}
            </Label>
            <Input
              id={`stock-${id}`}
              type="number"
              inputMode="numeric"
              min={MINIMUM_STOCK}
              max={PRODUCT_STOCK_MAX}
              className="w-28"
              value={editedStockBySizeId[id] ?? stock}
              onChange={(event) => changeStock(id, event.target.value)}
            />
          </li>
        ))}
      </ul>
    </Modal>
  );
};
