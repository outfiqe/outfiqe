import { formatRupees } from "@/features/crm/utils/format.utils";

import type { BrandPayout } from "../api/brandEarningsSchemas";

export const describePayoutBreakdown = ({
  grossAmount,
  platformFee,
  netAmount,
}: BrandPayout): string =>
  `Sold for ${formatRupees(grossAmount)} · Outfiqe fee ${formatRupees(platformFee)} · You earn ${formatRupees(netAmount)}`;
