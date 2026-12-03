import { z } from "zod";

import { PaymentMethod, PlatformFeeType } from "#generated/prisma/enums.js";

const NEXT_TIER_STEP = 1;
const FIRST_BAND_INDEX = 0;
const LAST_INDEX_OFFSET = 1;
const NO_MINIMUM_FEE = 0;

const RATE_PERCENT_MAX = 100;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const TIER_LADDER_FLOOR_PRICE = 0;
const REASON_MAX = 300;

const platformCommissionBandInputSchema = z.object({
  minPrice: z.number().int().nonnegative(),
  maxPrice: z.number().int().positive().nullable(),
  feeType: z
    .enum(PlatformFeeType)
    .default(PlatformFeeType.PERCENT)
    .refine((feeType) => feeType === PlatformFeeType.PERCENT, {
      message: "Flat fees are no longer supported; every band must be a percent rate.",
    }),
  ratePercent: z.number().nonnegative().max(RATE_PERCENT_MAX),
});

const bandsFormContiguousLadder = (
  bands: { minPrice: number; maxPrice: number | null }[],
): boolean => {
  const sortedBands = [...bands].sort((a, b) => a.minPrice - b.minPrice);
  const firstBand = sortedBands[FIRST_BAND_INDEX];
  const lastBand = sortedBands[sortedBands.length - LAST_INDEX_OFFSET];
  const startsAtFloorPrice = firstBand?.minPrice === TIER_LADDER_FLOOR_PRICE;
  const endsWithoutMaxPrice = lastBand?.maxPrice === null;
  const hasNoGapsOrOverlaps = sortedBands.every((band, index) => {
    const nextBand = sortedBands[index + NEXT_TIER_STEP];
    return (
      !nextBand ||
      (band.maxPrice !== null &&
        band.maxPrice > band.minPrice &&
        band.maxPrice === nextBand.minPrice)
    );
  });
  return startsAtFloorPrice && endsWithoutMaxPrice && hasNoGapsOrOverlaps;
};

export const createPlatformCommissionRuleSchema = z
  .object({
    tiers: z.array(platformCommissionBandInputSchema).min(1),
    minimumFeePerUnit: z.number().int().nonnegative().default(NO_MINIMUM_FEE),
  })
  .refine((body) => bandsFormContiguousLadder(body.tiers), {
    message:
      "Bands must be contiguous starting at 0 with no gaps or overlaps, and the highest band must be open-ended.",
    path: ["tiers"],
  });
export type CreatePlatformCommissionRuleBody = z.infer<typeof createPlatformCommissionRuleSchema>;

const gatewayPaymentMethodSchema = z.enum([PaymentMethod.ESEWA, PaymentMethod.KHALTI]);

export const createGatewayFeeRateSchema = z.object({
  paymentMethod: gatewayPaymentMethodSchema,
  ratePercent: z.number().nonnegative().max(RATE_PERCENT_MAX),
});
export type CreateGatewayFeeRateBody = z.infer<typeof createGatewayFeeRateSchema>;

export const createBrandCommissionExemptionSchema = z
  .object({
    brandId: z.uuid(),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    reason: z.string().trim().min(1).max(REASON_MAX),
  })
  .refine((body) => body.endsAt > body.startsAt, {
    message: "The end date must be after the start date.",
    path: ["endsAt"],
  });
export type CreateBrandCommissionExemptionBody = z.infer<
  typeof createBrandCommissionExemptionSchema
>;

export const listBrandCommissionExemptionsQuerySchema = z.object({
  brandId: z.uuid().optional(),
});
export type ListBrandCommissionExemptionsQuery = z.infer<
  typeof listBrandCommissionExemptionsQuerySchema
>;

export const exemptionIdParamSchema = z.object({ id: z.uuid() });
export type ExemptionIdParam = z.infer<typeof exemptionIdParamSchema>;

export const listBrandPayoutsQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});
export type ListBrandPayoutsQuery = z.infer<typeof listBrandPayoutsQuerySchema>;
