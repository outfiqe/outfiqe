import { ConfirmModal, DateInput, FormBanner, Label } from "@outfiqe/design-system";
import type { PolicyDocumentType } from "@outfiqe/types";
import { formatDateTime } from "@outfiqe/utils";
import { useId, useState } from "react";

import { POLICY_ACCEPTANCE_NOTES, POLICY_DOCUMENT_LABELS } from "../../constants/policyDocuments";

type PublishVersionModalProps = {
  documentType: PolicyDocumentType;
  versionNumber: number;
  requiresReacceptance: boolean;
  isPending: boolean;
  errorMessage: string | null;
  onConfirm: (effectiveAt: string | undefined) => void;
  onCancel: () => void;
};

export const PublishVersionModal = ({
  documentType,
  versionNumber,
  requiresReacceptance,
  isPending,
  errorMessage,
  onConfirm,
  onCancel,
}: PublishVersionModalProps) => {
  const effectiveAtId = useId();
  const [localEffectiveAt, setLocalEffectiveAt] = useState("");
  const effectiveAt = localEffectiveAt ? new Date(localEffectiveAt).toISOString() : undefined;
  const effectiveText = effectiveAt
    ? formatDateTime(effectiveAt)
    : `immediately (${formatDateTime(new Date().toISOString())})`;

  return (
    <ConfirmModal
      open
      title={`Publish ${POLICY_DOCUMENT_LABELS[documentType]} version ${versionNumber}?`}
      description="Publishing can't be undone. A published version can never be edited or deleted."
      confirmLabel="Publish version"
      pendingLabel="Publishing…"
      isPending={isPending}
      onConfirm={() => onConfirm(effectiveAt)}
      onCancel={onCancel}
    >
      <div className="space-y-3 text-sm text-foreground">
        {errorMessage && <FormBanner>{errorMessage}</FormBanner>}
        <div className="space-y-1.5">
          <Label htmlFor={effectiveAtId}>Takes effect from (leave empty for now)</Label>
          <DateInput
            id={effectiveAtId}
            includesTime
            value={localEffectiveAt}
            onChange={(event) => setLocalEffectiveAt(event.target.value)}
          />
        </div>
        <p>
          <span className="font-medium">Effective date:</span> {effectiveText}
        </p>
        <p className="text-muted-foreground">{POLICY_ACCEPTANCE_NOTES[documentType]}</p>
        {requiresReacceptance && (
          <p className="text-muted-foreground">
            People who accepted an earlier version are asked to accept again.
          </p>
        )}
      </div>
    </ConfirmModal>
  );
};
