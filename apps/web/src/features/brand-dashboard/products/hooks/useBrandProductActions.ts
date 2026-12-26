"use client";

import type { BrandProductActions } from "@outfiqe/components";
import { useState } from "react";

import { useAssignableProductTypes } from "@/features/products/hooks/useProductTypes";

import type { BrandProduct } from "../api/brandProductsSchemas";

export type BrandProductActionKind = "edit" | "stock" | "discount" | "sizeChart" | "delete";

export type ActiveBrandProductAction = { kind: BrandProductActionKind; product: BrandProduct };

export const useBrandProductActions = () => {
  const [activeAction, setActiveAction] = useState<ActiveBrandProductAction | null>(null);
  const { data: productTypes } = useAssignableProductTypes();
  const fitTypeSlugs = new Set(
    productTypes?.flatMap(({ slug, supportsFitRanges }) => (supportsFitRanges ? [slug] : [])),
  );

  const takesSizeChart = ({ type }: BrandProduct): boolean => fitTypeSlugs.has(type);

  const isMissingSizeChart = (product: BrandProduct): boolean => {
    const { isThrift, sizes } = product;
    return takesSizeChart(product) && !isThrift && sizes.some(({ fitRange }) => fitRange === null);
  };

  const actionsFor = (product: BrandProduct): BrandProductActions => {
    const open = (kind: BrandProductActionKind) => () => setActiveAction({ kind, product });
    return {
      onEdit: open("edit"),
      onManageStock: open("stock"),
      onManageDiscount: open("discount"),
      onEditSizeChart: takesSizeChart(product) ? open("sizeChart") : undefined,
      onDelete: open("delete"),
    };
  };

  return {
    activeAction,
    closeAction: () => setActiveAction(null),
    actionsFor,
    takesSizeChart,
    isMissingSizeChart,
  };
};
