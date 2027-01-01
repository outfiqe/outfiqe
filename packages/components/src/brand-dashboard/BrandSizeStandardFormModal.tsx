import type { SizeStandard, SizeStandardsApi } from "@outfiqe/client";
import { Modal } from "@outfiqe/design-system";
import { useEffect, useRef } from "react";

import { SizeStandardEditorActions } from "./BrandSizeStandardEditor";
import { BrandSizeStandardFields } from "./BrandSizeStandardFields";
import { useSizeStandardDraft } from "./useSizeStandardDraft";

type BrandSizeStandardFormModalProps = {
  sizeStandard?: SizeStandard;
  sizeStandardsApi: SizeStandardsApi;
  describeSaveError: (error: unknown) => string;
  onSaved?: (savedStandard: SizeStandard) => void;
  onClose: () => void;
};

export const BrandSizeStandardFormModal = ({
  sizeStandard,
  sizeStandardsApi,
  describeSaveError,
  onSaved,
  onClose,
}: BrandSizeStandardFormModalProps) => {
  const nameInputRef = useRef<HTMLInputElement>(null);
  const draft = useSizeStandardDraft({
    sizeStandard,
    sizeStandardsApi,
    onSaved: (savedStandard) => {
      onSaved?.(savedStandard);
      onClose();
    },
  });

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  return (
    <Modal
      open
      onClose={onClose}
      title={sizeStandard ? "Edit size standard" : "New size standard"}
      description="Products take their sizes from one of your size standards."
      footer={<SizeStandardEditorActions draft={draft} onCancel={onClose} />}
    >
      <BrandSizeStandardFields
        draft={draft}
        isNew={!sizeStandard}
        describeSaveError={describeSaveError}
        nameInputRef={nameInputRef}
      />
    </Modal>
  );
};
