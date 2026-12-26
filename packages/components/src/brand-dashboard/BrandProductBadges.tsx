import { Badge } from "@outfiqe/design-system";

import { PRODUCT_STATUS_DESCRIPTION } from "./brandDashboard.constants";
import type { BrandProductCardProduct } from "./brandDashboard.types";
import { StatusBadge } from "./StatusBadge";

type BrandProductBadgesProps = {
  product: Pick<BrandProductCardProduct, "status" | "isSoldOut" | "lowStock">;
  isMissingSizeChart: boolean;
};

export const BrandProductBadges = ({
  product: { status, isSoldOut, lowStock },
  isMissingSizeChart,
}: BrandProductBadgesProps) => (
  <span className="flex flex-wrap gap-1.5">
    <StatusBadge {...PRODUCT_STATUS_DESCRIPTION[status]} />
    {isSoldOut && <StatusBadge label="Sold out" tone="negative" />}
    {lowStock && !isSoldOut && <Badge showDot={false}>Low stock</Badge>}
    {isMissingSizeChart && <Badge showDot={false}>Add size chart</Badge>}
  </span>
);
