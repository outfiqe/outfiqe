import { Button } from "@outfiqe/design-system";
import { PRODUCT_AUDIENCE_LABEL } from "@outfiqe/utils";

import { ALL_AUDIENCES, type AudienceChoice } from "@/shared/components/AudienceFilter";

type TasteResultsEmptyStateProps = {
  categoryName: string;
  hasTypeFilter: boolean;
  audience: AudienceChoice;
  onShowAll: () => void;
};

export const TasteResultsEmptyState = ({
  categoryName,
  hasTypeFilter,
  audience,
  onShowAll,
}: TasteResultsEmptyStateProps) => {
  const hasAudienceFilter = audience !== ALL_AUDIENCES;
  const audienceEnding = hasAudienceFilter ? ` under ${PRODUCT_AUDIENCE_LABEL[audience]}` : "";

  if (!hasTypeFilter && !hasAudienceFilter) {
    return (
      <p className="mt-12 text-sm text-muted-foreground">
        No pieces in {categoryName} yet. Check back soon.
      </p>
    );
  }

  return (
    <div className="mt-12 flex flex-col items-start gap-3">
      <p className="text-sm text-muted-foreground">
        {hasTypeFilter
          ? `No pieces of this type yet${audienceEnding}.`
          : `No pieces in ${categoryName} yet${audienceEnding}.`}
      </p>
      <Button variant="outline" size="sm" onClick={onShowAll}>
        Show all {categoryName}
      </Button>
    </div>
  );
};
