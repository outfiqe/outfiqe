import { formatDate } from "@outfiqe/utils";

import { StatusBadge } from "../record-list/StatusBadge";
import { PAYOUT_STATUS_DESCRIPTION } from "./brandDashboard.constants";
import type { BrandPlatformComponents, BrandSaleRowSale } from "./brandDashboard.types";
import { describeSaleBreakdown } from "./brandDashboard.utils";
import { BrandListRow } from "./BrandListRow";

type BrandSaleRowProps = BrandPlatformComponents & {
  sale: BrandSaleRowSale;
  href?: string;
};

export const BrandSaleRow = ({ sale, href, ...platformComponents }: BrandSaleRowProps) => {
  const { productName, imageUrl, status, createdAt, platformFundedDiscountApplied } = sale;

  return (
    <BrandListRow
      {...platformComponents}
      href={href}
      imageUrl={imageUrl}
      title={productName}
      details={
        <>
          <span className="block">{describeSaleBreakdown(sale)}</span>
          {platformFundedDiscountApplied && (
            <span className="block">
              Outfiqe paid for a discount on this sale, so your earnings are unchanged.
            </span>
          )}
          <span className="block">
            <time dateTime={createdAt}>{formatDate(createdAt)}</time>
          </span>
        </>
      }
      trailing={<StatusBadge {...PAYOUT_STATUS_DESCRIPTION[status]} />}
    />
  );
};
