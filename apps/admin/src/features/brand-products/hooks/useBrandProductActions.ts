import type { BrandProductActions } from "@outfiqe/components";
import { useState } from "react";

import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";

import type { BrandProduct } from "../api/brandProductsSchemas";
import { toFitTypeSlugs } from "../utils/productSizes.utils";
import { useAssignableProductTypes } from "./useProductFormOptions";

export type BrandProductAction = {
  kind: "edit" | "stock" | "sale" | "sizeChart" | "delete";
  product: BrandProduct;
};

export const useBrandProductActions = () => {
  const [productAction, setProductAction] = useState<BrandProductAction | null>(null);
  const { can } = useBrandWorkspaceAccess();
  const canEditProducts = can(BRAND_PERMISSION.PRODUCTS_EDIT);
  const canManageStock = can(BRAND_PERMISSION.STOCK_MANAGE);
  const canManagePrices = can(BRAND_PERMISSION.PRICES_MANAGE);
  const { data: productTypes } = useAssignableProductTypes(canEditProducts);
  const fitTypeSlugs = toFitTypeSlugs(productTypes);

  const takesSizeChart = ({ type }: BrandProduct): boolean => fitTypeSlugs.has(type);

  const isMissingSizeChart = (product: BrandProduct): boolean => {
    const { isThrift, sizes } = product;
    return takesSizeChart(product) && !isThrift && sizes.some(({ fitRange }) => fitRange === null);
  };

  const buildActions = (product: BrandProduct): BrandProductActions => {
    const openAction = (kind: BrandProductAction["kind"]) => () =>
      setProductAction({ kind, product });

    return {
      onEdit: canEditProducts ? openAction("edit") : undefined,
      onManageStock: canManageStock ? openAction("stock") : undefined,
      onManageDiscount: canManagePrices ? openAction("sale") : undefined,
      onEditSizeChart:
        canEditProducts && takesSizeChart(product) ? openAction("sizeChart") : undefined,
      onDelete: canEditProducts ? openAction("delete") : undefined,
    };
  };

  return {
    productAction,
    closeAction: () => setProductAction(null),
    buildActions,
    takesSizeChart,
    isMissingSizeChart,
  };
};
