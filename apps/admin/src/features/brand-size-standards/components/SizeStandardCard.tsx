import type { SizeStandard } from "@outfiqe/client";
import { BrandSizeStandardCard } from "@outfiqe/components";
import { ConfirmModal } from "@outfiqe/design-system";
import { useArchiveSizeStandard } from "@outfiqe/hooks";
import { useState } from "react";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";

import { sizeStandardsApi } from "../api/sizeStandardsApi";
import { SizeStandardFormModal } from "./SizeStandardFormModal";

type SizeStandardCardProps = {
  sizeStandard: SizeStandard;
  editBlockedReason: string | undefined;
};

export const SizeStandardCard = ({ sizeStandard, editBlockedReason }: SizeStandardCardProps) => {
  const {
    mutate: archiveSizeStandard,
    isPending: isArchiving,
    error: archiveError,
  } = useArchiveSizeStandard(sizeStandardsApi);
  const [isEditing, setIsEditing] = useState(false);
  const [isConfirmingArchive, setIsConfirmingArchive] = useState(false);

  return (
    <li>
      <BrandSizeStandardCard
        sizeStandard={sizeStandard}
        editBlockedReason={editBlockedReason}
        archiveErrorMessage={archiveError ? getBrandActionErrorMessage(archiveError) : undefined}
        isArchiving={isArchiving}
        onEdit={() => setIsEditing(true)}
        onArchive={() => setIsConfirmingArchive(true)}
      />

      {isEditing && (
        <SizeStandardFormModal sizeStandard={sizeStandard} onClose={() => setIsEditing(false)} />
      )}
      <ConfirmModal
        open={isConfirmingArchive}
        title="Archive this size standard?"
        description="Products already using it keep their sizes. You can't pick it for new products."
        confirmLabel="Archive"
        cancelLabel="Keep it"
        destructive
        isPending={isArchiving}
        onConfirm={() =>
          archiveSizeStandard(sizeStandard.id, {
            onSettled: () => setIsConfirmingArchive(false),
          })
        }
        onCancel={() => setIsConfirmingArchive(false)}
      />
    </li>
  );
};
