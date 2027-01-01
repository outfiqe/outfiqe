import {
  containsSizeLabel,
  moveSizeLabel,
  SIZE_STANDARD_LIMIT,
  sizeLabelSchema,
  type SizeStandard,
  sizeStandardFormSchema,
  type SizeStandardsApi,
  type SizeStandardTemplate,
} from "@outfiqe/client";
import { useSaveSizeStandard } from "@outfiqe/hooks";
import { useState } from "react";

type SizeStandardDraftOptions = {
  sizeStandard?: SizeStandard;
  sizeStandardsApi: SizeStandardsApi;
  onSaved: (savedStandard: SizeStandard) => void;
};

export const useSizeStandardDraft = ({
  sizeStandard,
  sizeStandardsApi,
  onSaved,
}: SizeStandardDraftOptions) => {
  const {
    mutateAsync: saveSizeStandard,
    isPending: isSaving,
    error: saveError,
  } = useSaveSizeStandard(sizeStandardsApi, sizeStandard?.id ?? null);
  const [name, setName] = useState(sizeStandard?.name ?? "");
  const [labels, setLabels] = useState<string[]>(
    () => sizeStandard?.labels.map(({ label }) => label) ?? [],
  );
  const [newLabel, setNewLabel] = useState("");
  const [validationMessage, setValidationMessage] = useState<string | null>(null);

  const addNewLabel = () => {
    const parsedLabel = sizeLabelSchema.safeParse(newLabel);
    if (!parsedLabel.success) {
      setValidationMessage(parsedLabel.error.issues[0]?.message ?? null);
      return;
    }
    if (containsSizeLabel(labels, parsedLabel.data)) {
      setValidationMessage(`${parsedLabel.data} is already in this size standard`);
      return;
    }
    setLabels([...labels, parsedLabel.data]);
    setNewLabel("");
    setValidationMessage(null);
  };

  const startFromTemplate = (template: SizeStandardTemplate) => {
    setLabels([...template.labels]);
    if (name.trim() === "") setName(template.name);
    setValidationMessage(null);
  };

  const saveDraft = async () => {
    const parsedDraft = sizeStandardFormSchema.safeParse({ name, labels });
    if (!parsedDraft.success) {
      setValidationMessage(parsedDraft.error.issues[0]?.message ?? null);
      return;
    }
    setValidationMessage(null);
    try {
      onSaved(await saveSizeStandard(parsedDraft.data));
    } catch {
      return;
    }
  };

  return {
    name,
    setName,
    labels,
    moveLabel: (position: number, step: number) => setLabels(moveSizeLabel(labels, position, step)),
    removeLabel: (removedLabel: string) =>
      setLabels(labels.filter((label) => label !== removedLabel)),
    newLabel,
    setNewLabel,
    addNewLabel,
    hasReachedSizeLimit: labels.length >= SIZE_STANDARD_LIMIT.MAX_SIZES,
    startFromTemplate,
    validationMessage,
    saveDraft,
    isSaving,
    saveError,
  };
};

export type SizeStandardDraft = ReturnType<typeof useSizeStandardDraft>;
