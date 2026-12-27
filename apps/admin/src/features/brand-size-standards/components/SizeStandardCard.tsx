import { Button, ConfirmModal, FormBanner } from "@outfiqe/design-system";
import { useState } from "react";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";

import type { SizeStandard } from "../api/sizeStandardsSchemas";
import { useArchiveSizeStandard } from "../hooks/useSizeStandardMutations";
import { summarizeLabels } from "../utils/sizeStandardEditor.utils";
import { SizeStandardFormModal } from "./SizeStandardFormModal";

type SizeStandardCardProps = {
  sizeStandard: SizeStandard;
  editBlockedReason: string | undefined;
};

export const SizeStandardCard = ({ sizeStandard, editBlockedReason }: SizeStandardCardProps) => {
  const { id, name, labels } = sizeStandard;
  const archiveSizeStandard = useArchiveSizeStandard();
  const [isEditing, setIsEditing] = useState(false);
  const [isConfirmingArchive, setIsConfirmingArchive] = useState(false);

  return (
    <li className="break-words rounded-xl border border-border bg-card p-4">
      <h2 className="text-sm font-semibold text-foreground">{name}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{summarizeLabels(labels)}</p>

      {archiveSizeStandard.isError && (
        <div className="mt-3">
          <FormBanner>{getBrandActionErrorMessage(archiveSizeStandard.error)}</FormBanner>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabledReason={editBlockedReason}
          aria-label={`Edit ${name}`}
          onClick={() => setIsEditing(true)}
        >
          Edit
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabledReason={editBlockedReason}
          aria-label={`Archive ${name}`}
          onClick={() => setIsConfirmingArchive(true)}
        >
          Archive
        </Button>
      </div>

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
        isPending={archiveSizeStandard.isPending}
        onConfirm={() =>
          archiveSizeStandard.mutate(id, { onSettled: () => setIsConfirmingArchive(false) })
        }
        onCancel={() => setIsConfirmingArchive(false)}
      />
    </li>
  );
};
