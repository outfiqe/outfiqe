import { BASIS_POINTS_PER_WHOLE } from "../money";

const NOTHING_CHARGED = 0;
const FIRST_BAND_INDEX = 0;
const NEXT_BAND_STEP = 1;

export type CommissionBand = {
  minPrice: number;
  maxPrice: number | null;
  ratePercentBasisPoints: number;
};

export type MarginalCommissionRule = {
  bands: CommissionBand[];
  minimumFeePerUnit: number;
};

const sortBandsByFloor = <Band extends { minPrice: number }>(bands: Band[]): Band[] =>
  [...bands].sort((first, second) => first.minPrice - second.minPrice);

const portionOfPriceInsideBand = (unitPrice: number, band: CommissionBand): number => {
  const ceiling = band.maxPrice === null ? unitPrice : Math.min(unitPrice, band.maxPrice);
  return Math.max(NOTHING_CHARGED, ceiling - band.minPrice);
};

export const computeMarginalPlatformFeePerUnit = (
  unitPrice: number,
  { bands, minimumFeePerUnit }: MarginalCommissionRule,
): number => {
  const unroundedFeeTimesBasisPoints = bands.reduce(
    (total, band) =>
      total + portionOfPriceInsideBand(unitPrice, band) * band.ratePercentBasisPoints,
    NOTHING_CHARGED,
  );
  const bandFee = Math.round(unroundedFeeTimesBasisPoints / BASIS_POINTS_PER_WHOLE);
  return Math.min(unitPrice, Math.max(minimumFeePerUnit, bandFee));
};

export const computeMarginalPlatformFeeForLine = (
  unitPrice: number,
  quantity: number,
  rule: MarginalCommissionRule,
): number => computeMarginalPlatformFeePerUnit(unitPrice, rule) * quantity;

export const findHighestBandReached = <Band extends { minPrice: number }>(
  unitPrice: number,
  bands: Band[],
): Band | null => {
  const sortedBands = sortBandsByFloor(bands);
  const bandsReached = sortedBands.filter(
    (band, index) => index === FIRST_BAND_INDEX || band.minPrice < unitPrice,
  );
  return bandsReached[bandsReached.length - NEXT_BAND_STEP] ?? null;
};
