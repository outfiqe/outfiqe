import type { SizeStandard, SizeStandardsApi } from "@outfiqe/client";
import { Button } from "@outfiqe/design-system";

import { BrandSizeStandardFields } from "./BrandSizeStandardFields";
import { type SizeStandardDraft, useSizeStandardDraft } from "./useSizeStandardDraft";

type SizeStandardEditorActionsProps = {
  draft: SizeStandardDraft;
  onCancel: () => void;
};

export const SizeStandardEditorActions = ({ draft, onCancel }: SizeStandardEditorActionsProps) => (
  <div className="flex justify-end gap-2">
    <Button type="button" variant="outline" onClick={onCancel}>
      Cancel
    </Button>
    <Button type="button" isLoading={draft.isSaving} onClick={() => void draft.saveDraft()}>
      Save size standard
    </Button>
  </div>
);

type BrandSizeStandardEditorProps = {
  sizeStandard?: SizeStandard;
  sizeStandardsApi: SizeStandardsApi;
  describeSaveError: (error: unknown) => string;
  onSaved: (savedStandard: SizeStandard) => void;
  onCancel: () => void;
};

export const BrandSizeStandardEditor = ({
  sizeStandard,
  sizeStandardsApi,
  describeSaveError,
  onSaved,
  onCancel,
}: BrandSizeStandardEditorProps) => {
  const draft = useSizeStandardDraft({ sizeStandard, sizeStandardsApi, onSaved });

  return (
    <div className="space-y-4">
      <BrandSizeStandardFields
        draft={draft}
        isNew={!sizeStandard}
        describeSaveError={describeSaveError}
      />
      <SizeStandardEditorActions draft={draft} onCancel={onCancel} />
    </div>
  );
};
