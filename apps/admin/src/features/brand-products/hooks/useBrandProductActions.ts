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
  const { can, getBlockedReason } = useBrandWorkspaceAccess();
  const canEditProducts = can(BRAND_PERMISSION.PRODUCTS_EDIT);
  const editBlockedReason = getBlockedReason(BRAND_PERMISSION.PRODUCTS_EDIT);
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
      onEdit: openAction("edit"),
      onManageStock: openAction("stock"),
      onManageDiscount: openAction("sale"),
      onEditSizeChart: takesSizeChart(product) ? openAction("sizeChart") : undefined,
      onDelete: openAction("delete"),
      blockedReasons: {
        onEdit: editBlockedReason,
        onManageStock: getBlockedReason(BRAND_PERMISSION.STOCK_MANAGE),
        onManageDiscount: getBlockedReason(BRAND_PERMISSION.PRICES_MANAGE),
        onEditSizeChart: editBlockedReason,
        onDelete: editBlockedReason,
      },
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
