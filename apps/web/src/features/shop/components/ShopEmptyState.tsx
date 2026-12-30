import { Button } from "@outfiqe/design-system";
import { PRODUCT_AUDIENCE_LABEL } from "@outfiqe/utils";

import { ALL_AUDIENCES, type AudienceChoice } from "@/shared/components/AudienceFilter";

const describeEmptyShop = (audience: AudienceChoice, thriftOnly: boolean): string => {
  const audienceEnding =
    audience === ALL_AUDIENCES ? "" : ` under ${PRODUCT_AUDIENCE_LABEL[audience]}`;
  if (thriftOnly) return `No thrift pieces here yet${audienceEnding}.`;
  return audienceEnding
    ? `No pieces here yet${audienceEnding}.`
    : "No pieces here yet. Check back soon.";
};

type ShopEmptyStateProps = {
  audience: AudienceChoice;
  thriftOnly: boolean;
  onShowAll: () => void;
};

export const ShopEmptyState = ({ audience, thriftOnly, onShowAll }: ShopEmptyStateProps) => (
  <div className="mt-12 flex flex-col items-start gap-3">
    <p className="text-sm text-muted-foreground">{describeEmptyShop(audience, thriftOnly)}</p>
    {(thriftOnly || audience !== ALL_AUDIENCES) && (
      <Button variant="outline" size="sm" onClick={onShowAll}>
        Show all pieces
      </Button>
    )}
  </div>
);
