import { DiscountFormModal } from "@/features/brand-discounts/components/DiscountFormModal";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";

import type { BrandProductAction } from "../hooks/useBrandProductActions";
import { DeleteProductModal } from "./DeleteProductModal";
import { EditProductModal } from "./EditProductModal";
import { SizeChartModal } from "./SizeChartModal";
import { StockModal } from "./StockModal";

type BrandProductActionModalsProps = {
  productAction: BrandProductAction | null;
  onClose: () => void;
  onDeleted?: () => void;
};

export const BrandProductActionModals = ({
  productAction,
  onClose,
  onDeleted = onClose,
}: BrandProductActionModalsProps) => {
  const { can } = useBrandWorkspaceAccess();
  if (!productAction) return null;
  const { kind, product } = productAction;

  switch (kind) {
    case "edit":
      return (
        <EditProductModal
          product={product}
          canChangePrice={can(BRAND_PERMISSION.PRICES_MANAGE)}
          canChangeType={can(BRAND_PERMISSION.STOCK_MANAGE)}
          onClose={onClose}
        />
      );
    case "stock":
      return <StockModal product={product} onClose={onClose} />;
    case "sale":
      return <DiscountFormModal product={product} onClose={onClose} />;
    case "sizeChart":
      return <SizeChartModal product={product} onClose={onClose} />;
    case "delete":
      return <DeleteProductModal product={product} onClose={onClose} onDeleted={onDeleted} />;
    default: {
      const unhandledProductAction: never = kind;
      throw new Error(`Unhandled product action: ${unhandledProductAction}`);
    }
  }
};
