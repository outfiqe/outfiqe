import { type SizeStandard, summarizeSizeLabels } from "@outfiqe/client";
import { Button, cn, FormBanner } from "@outfiqe/design-system";

import { RECORD_CARD_CLASS_NAME } from "../record-list/recordList.constants";

type BrandSizeStandardCardProps = {
  sizeStandard: SizeStandard;
  editBlockedReason?: string;
  archiveErrorMessage?: string;
  isArchiving: boolean;
  onEdit: () => void;
  onArchive: () => void;
};

export const BrandSizeStandardCard = ({
  sizeStandard,
  editBlockedReason,
  archiveErrorMessage,
  isArchiving,
  onEdit,
  onArchive,
}: BrandSizeStandardCardProps) => {
  const { name, labels } = sizeStandard;

  return (
    <div className={cn(RECORD_CARD_CLASS_NAME, "break-words p-4")}>
      <h2 className="text-sm font-semibold text-foreground">{name}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{summarizeSizeLabels(labels)}</p>

      {archiveErrorMessage && (
        <div className="mt-3">
          <FormBanner>{archiveErrorMessage}</FormBanner>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabledReason={editBlockedReason}
          aria-label={`Edit ${name}`}
          onClick={onEdit}
        >
          Edit
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={isArchiving}
          disabledReason={editBlockedReason}
          aria-label={`Archive ${name}`}
          onClick={onArchive}
        >
          Archive
        </Button>
      </div>
    </div>
  );
};
