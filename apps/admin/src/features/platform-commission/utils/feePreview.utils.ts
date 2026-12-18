import { BASIS_POINTS_PER_PERCENT, computeMarginalPlatformFeePerUnit } from "@outfiqe/utils";

import { SAMPLE_UNIT_PRICES } from "../constants/feePreview.constants";
import { type TierRowState, validateLadder, validateMinimumFee } from "../schemas/ladder.schema";

const NO_MAX_PRICE_TEXT = "";
const NO_ROW_ERRORS = 0;

export type FeePreviewRow = {
  unitPrice: number;
  platformFee: number;
  brandShare: number;
};

export const buildFeePreviewRows = (
  tierRows: TierRowState[],
  minimumFeeText: string,
): FeePreviewRow[] | null => {
  const { rowErrorsByKey, ladderError } = validateLadder(tierRows);
  const hasProblem =
    Object.keys(rowErrorsByKey).length > NO_ROW_ERRORS ||
    ladderError !== null ||
    validateMinimumFee(minimumFeeText) !== null;
  if (hasProblem) return null;

  const rule = {
    minimumFeePerUnit: Number(minimumFeeText),
    bands: tierRows.map((tierRow) => ({
      minPrice: Number(tierRow.minPrice),
      maxPrice: tierRow.maxPrice === NO_MAX_PRICE_TEXT ? null : Number(tierRow.maxPrice),
      ratePercentBasisPoints: Math.round(Number(tierRow.ratePercent) * BASIS_POINTS_PER_PERCENT),
    })),
  };

  return SAMPLE_UNIT_PRICES.map((unitPrice) => {
    const platformFee = computeMarginalPlatformFeePerUnit(unitPrice, rule);
    return { unitPrice, platformFee, brandShare: unitPrice - platformFee };
  });
};
