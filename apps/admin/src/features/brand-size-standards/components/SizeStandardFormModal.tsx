import { Button, FormBanner, Input, Label, Modal } from "@outfiqe/design-system";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";

import type { SizeStandard } from "../api/sizeStandardsSchemas";
import {
  MAX_SIZES_PER_STANDARD,
  MOVE_STEP,
  SIZE_STANDARD_NAME_MAX_LENGTH,
  SIZE_STANDARD_TEMPLATES,
} from "../constants/sizeStandards.constants";
import { useSaveSizeStandard } from "../hooks/useSizeStandardMutations";
import { sizeLabelSchema, sizeStandardFormSchema } from "../schemas/sizeStandardForm.schema";
import { containsLabel, moveLabel } from "../utils/sizeStandardEditor.utils";

const FIRST_POSITION = 0;
const LAST_POSITION_OFFSET = 1;

type SizeStandardFormModalProps = {
  sizeStandard?: SizeStandard;
  onSaved?: (sizeStandard: SizeStandard) => void;
  onClose: () => void;
};

export const SizeStandardFormModal = ({
  sizeStandard,
  onSaved,
  onClose,
}: SizeStandardFormModalProps) => {
  const nameInputId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const newSizeInputId = useId();
  const saveSizeStandard = useSaveSizeStandard(sizeStandard?.id ?? null);
  const [name, setName] = useState(sizeStandard?.name ?? "");
  const [labels, setLabels] = useState<string[]>(
    () => sizeStandard?.labels.map(({ label }) => label) ?? [],
  );
  const [newLabel, setNewLabel] = useState("");
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const hasReachedSizeLimit = labels.length >= MAX_SIZES_PER_STANDARD;

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  const addNewLabel = () => {
    const parsedLabel = sizeLabelSchema.safeParse(newLabel);
    if (!parsedLabel.success) {
      setValidationMessage(parsedLabel.error.issues[0]?.message ?? null);
      return;
    }
    if (containsLabel(labels, parsedLabel.data)) {
      setValidationMessage(`${parsedLabel.data} is already in this size standard`);
      return;
    }
    setLabels([...labels, parsedLabel.data]);
    setNewLabel("");
    setValidationMessage(null);
  };

  const addNewLabelOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    addNewLabel();
  };

  const startFromTemplate = (template: (typeof SIZE_STANDARD_TEMPLATES)[number]) => {
    setLabels([...template.labels]);
    if (name.trim() === "") setName(template.name);
    setValidationMessage(null);
  };

  const submitSizeStandard = () => {
    const parsedForm = sizeStandardFormSchema.safeParse({ name, labels });
    if (!parsedForm.success) {
      setValidationMessage(parsedForm.error.issues[0]?.message ?? null);
      return;
    }
    setValidationMessage(null);
    saveSizeStandard.mutate(parsedForm.data, {
      onSuccess: (savedSizeStandard) => {
        onSaved?.(savedSizeStandard);
        onClose();
      },
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={sizeStandard ? "Edit size standard" : "New size standard"}
      description="Products take their sizes from one of your size standards."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button isLoading={saveSizeStandard.isPending} onClick={submitSizeStandard}>
            Save size standard
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {saveSizeStandard.isError && (
          <FormBanner>{getBrandActionErrorMessage(saveSizeStandard.error)}</FormBanner>
        )}

        <div>
          <Label htmlFor={nameInputId}>Name</Label>
          <Input
            ref={nameInputRef}
            id={nameInputId}
            placeholder="Tops, letter sizes"
            maxLength={SIZE_STANDARD_NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        {!sizeStandard && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-foreground">Start from</p>
            <div className="flex flex-wrap gap-2">
              {SIZE_STANDARD_TEMPLATES.map((template) => (
                <Button
                  key={template.name}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => startFromTemplate(template)}
                >
                  {template.name}
                </Button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              A starting point only. Rename, reorder or remove any size.
            </p>
          </div>
        )}

        <div>
          <p className="mb-1.5 text-sm font-medium text-foreground">Sizes, smallest first</p>
          {labels.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sizes yet. Add the first one below.</p>
          ) : (
            <ol className="space-y-1.5">
              {labels.map((label, position) => (
                <li
                  key={label}
                  className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5"
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {label}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Move ${label} earlier`}
                    disabled={position === FIRST_POSITION}
                    onClick={() => setLabels(moveLabel(labels, position, MOVE_STEP.EARLIER))}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Move ${label} later`}
                    disabled={position === labels.length - LAST_POSITION_OFFSET}
                    onClick={() => setLabels(moveLabel(labels, position, MOVE_STEP.LATER))}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Remove ${label}`}
                    onClick={() => setLabels(labels.filter((kept) => kept !== label))}
                  >
                    <X aria-hidden />
                  </Button>
                </li>
              ))}
            </ol>
          )}

          <div className="mt-2 flex gap-2">
            <Label htmlFor={newSizeInputId} className="sr-only">
              New size
            </Label>
            <Input
              id={newSizeInputId}
              placeholder={hasReachedSizeLimit ? "Size limit reached" : "For example M or 32"}
              value={newLabel}
              disabled={hasReachedSizeLimit}
              onChange={(event) => setNewLabel(event.target.value)}
              onKeyDown={addNewLabelOnEnter}
            />
            <Button
              type="button"
              variant="outline"
              disabled={hasReachedSizeLimit}
              onClick={addNewLabel}
            >
              Add size
            </Button>
          </div>
        </div>

        {validationMessage && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {validationMessage}
          </p>
        )}
      </div>
    </Modal>
  );
};
