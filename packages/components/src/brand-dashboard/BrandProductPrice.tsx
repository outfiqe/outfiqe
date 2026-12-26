import { formatRupees } from "./brandDashboard.utils";

type BrandProductPriceProps = { price: number; effectivePrice: number };

export const BrandProductPrice = ({ price, effectivePrice }: BrandProductPriceProps) =>
  effectivePrice < price ? (
    <>
      <span className="font-semibold text-primary-strong">{formatRupees(effectivePrice)}</span>{" "}
      <s className="text-muted-foreground">{formatRupees(price)}</s>
    </>
  ) : (
    <span className="text-muted-foreground">{formatRupees(price)}</span>
  );
