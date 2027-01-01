import {
  SIZE_LABEL_MOVE_STEP,
  SIZE_STANDARD_LIMIT,
  SIZE_STANDARD_TEMPLATES,
} from "@outfiqe/client";
import { Button, FormBanner, Input, Label } from "@outfiqe/design-system";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { type KeyboardEvent, type RefObject, useId } from "react";

import type { SizeStandardDraft } from "./useSizeStandardDraft";

const FIRST_POSITION = 0;
const LAST_POSITION_OFFSET = 1;

type SizeLabelListProps = Pick<SizeStandardDraft, "labels" | "moveLabel" | "removeLabel">;

const SizeLabelList = ({ labels, moveLabel, removeLabel }: SizeLabelListProps) => (
  <ol className="space-y-1.5">
    {labels.map((label, position) => (
      <li
        key={label}
        className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5"
      >
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{label}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Move ${label} earlier`}
          disabled={position === FIRST_POSITION}
          onClick={() => moveLabel(position, SIZE_LABEL_MOVE_STEP.EARLIER)}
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
          onClick={() => moveLabel(position, SIZE_LABEL_MOVE_STEP.LATER)}
        >
          <ArrowDown aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Remove ${label}`}
          onClick={() => removeLabel(label)}
        >
          <X aria-hidden />
        </Button>
      </li>
    ))}
  </ol>
);

type BrandSizeStandardFieldsProps = {
  draft: SizeStandardDraft;
  isNew: boolean;
  describeSaveError: (error: unknown) => string;
  nameInputRef?: RefObject<HTMLInputElement | null>;
};

export const BrandSizeStandardFields = ({
  draft,
  isNew,
  describeSaveError,
  nameInputRef,
}: BrandSizeStandardFieldsProps) => {
  const nameInputId = useId();
  const newLabelInputId = useId();
  const { name, labels, newLabel, hasReachedSizeLimit, validationMessage, saveError } = draft;

  const addNewLabelOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    draft.addNewLabel();
  };

  return (
    <div className="space-y-4">
      {saveError && <FormBanner>{describeSaveError(saveError)}</FormBanner>}

      <div>
        <Label htmlFor={nameInputId}>Name</Label>
        <Input
          ref={nameInputRef}
          id={nameInputId}
          placeholder="Tops, letter sizes"
          maxLength={SIZE_STANDARD_LIMIT.NAME_MAX_LENGTH}
          value={name}
          onChange={(event) => draft.setName(event.target.value)}
        />
      </div>

      {isNew && (
        <div>
          <p className="mb-1.5 text-sm font-medium text-foreground">Start from</p>
          <div className="flex flex-wrap gap-2">
            {SIZE_STANDARD_TEMPLATES.map((template) => (
              <Button
                key={template.name}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => draft.startFromTemplate(template)}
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
          <SizeLabelList
            labels={labels}
            moveLabel={draft.moveLabel}
            removeLabel={draft.removeLabel}
          />
        )}

        <div className="mt-2 flex gap-2">
          <Label htmlFor={newLabelInputId} className="sr-only">
            New size
          </Label>
          <Input
            id={newLabelInputId}
            placeholder={hasReachedSizeLimit ? "Size limit reached" : "For example M or 32"}
            value={newLabel}
            disabled={hasReachedSizeLimit}
            onChange={(event) => draft.setNewLabel(event.target.value)}
            onKeyDown={addNewLabelOnEnter}
          />
          <Button
            type="button"
            variant="outline"
            disabled={hasReachedSizeLimit}
            onClick={draft.addNewLabel}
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
  );
};
