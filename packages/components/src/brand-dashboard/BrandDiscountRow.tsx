import { Badge, Button } from "@outfiqe/design-system";
import { formatDate } from "@outfiqe/utils";

import type { BrandDiscountRowProduct, BrandPlatformComponents } from "./brandDashboard.types";
import { describeDiscountSize, formatRupees } from "./brandDashboard.utils";
import { BrandListRow } from "./BrandListRow";

type BrandDiscountRowProps = BrandPlatformComponents & {
  product: BrandDiscountRowProduct;
  href: string;
  onEditSale: () => void;
  onRemoveSale: () => void;
};

export const BrandDiscountRow = ({
  product,
  href,
  onEditSale,
  onRemoveSale,
  ...platformComponents
}: BrandDiscountRowProps) => {
  const { name, imageUrl, price, effectivePrice, activeDiscount } = product;

  return (
    <BrandListRow
      {...platformComponents}
      href={href}
      imageUrl={imageUrl}
      title={name}
      details={
        activeDiscount ? (
          <>
            <span className="block">
              <span className="font-semibold text-primary-strong">
                {formatRupees(effectivePrice)}
              </span>{" "}
              <s>{formatRupees(price)}</s>
            </span>
            <span className="block">
              {activeDiscount.endsAt
                ? `Until ${formatDate(activeDiscount.endsAt)}`
                : "Until you remove it"}
            </span>
          </>
        ) : (
          <>
            <span className="block">{formatRupees(price)}</span>
            <span className="block">No sale</span>
          </>
        )
      }
      trailing={
        activeDiscount && (
          <Badge tone="positive" showDot={false}>
            {describeDiscountSize(activeDiscount)}
          </Badge>
        )
      }
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            aria-label={`${activeDiscount ? "Edit sale for" : "Start sale for"} ${name}`}
            onClick={onEditSale}
          >
            {activeDiscount ? "Edit" : "Start sale"}
          </Button>
          {activeDiscount && (
            <Button
              variant="outline"
              size="sm"
              aria-label={`Remove sale for ${name}`}
              onClick={onRemoveSale}
            >
              Remove
            </Button>
          )}
        </>
      }
    />
  );
};
