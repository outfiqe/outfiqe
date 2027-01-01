import type { ProductSizeInput } from "@outfiqe/client";
import {
  EMPTY_FIT_RANGE_DRAFT,
  findSizeChartWarnings,
  type FitRangeDraft,
  toFitRange,
} from "@outfiqe/utils";

import type { SizeStandard } from "@/features/brand-size-standards/api/sizeStandardsSchemas";

import type { AssignableProductType } from "../api/productFormOptionsSchemas";
import type { ProductSizeRowValues } from "../schemas/productForm.schema";

const NO_STOCK_YET = "0";

export const toFitTypeSlugs = (productTypes: AssignableProductType[] = []): Set<string> =>
  new Set(productTypes.flatMap(({ slug, supportsFitRanges }) => (supportsFitRanges ? [slug] : [])));

export const toSizeRows = (sizeStandard: SizeStandard | undefined): ProductSizeRowValues[] =>
  (sizeStandard?.labels ?? []).map(({ id, label }) => ({
    standardLabelId: id,
    label,
    isOffered: true,
    stock: NO_STOCK_YET,
    fitRange: EMPTY_FIT_RANGE_DRAFT,
  }));

export const clearFitRanges = (rows: ProductSizeRowValues[]): ProductSizeRowValues[] =>
  rows.map((row) => ({ ...row, fitRange: EMPTY_FIT_RANGE_DRAFT }));

export const toSizeInputs = (
  rows: ProductSizeRowValues[],
  supportsFitRanges: boolean,
): ProductSizeInput[] =>
  rows
    .filter(({ isOffered }) => isOffered)
    .map(({ standardLabelId, stock, fitRange }) => {
      const sizeInput: ProductSizeInput = { standardLabelId, stock: Number(stock) };
      const chartedRange = supportsFitRanges ? toFitRange(fitRange) : null;
      if (chartedRange) sizeInput.fitRange = chartedRange;
      return sizeInput;
    });

export const listSizeChartWarnings = (
  sizesInOrder: { label: string; fitRange: FitRangeDraft }[],
): string[] =>
  findSizeChartWarnings(
    sizesInOrder.map(({ label, fitRange }) => ({ label, fitRange: toFitRange(fitRange) })),
  );
