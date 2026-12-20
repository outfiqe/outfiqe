"use client";

import { Select } from "@outfiqe/design-system";
import { LOOK_CATEGORY_LABEL, LOOK_CATEGORY_VALUES, type LookCategoryValue } from "@outfiqe/utils";
import { useId } from "react";

type CategoryPickerProps = {
  selected: LookCategoryValue | undefined;
  onSelect: (category: LookCategoryValue) => void;
  error?: string;
};

const isLookCategory = (value: string): value is LookCategoryValue =>
  LOOK_CATEGORY_VALUES.some((category) => category === value);

export const CategoryPicker = ({ selected, onSelect, error }: CategoryPickerProps) => {
  const selectId = useId();
  const errorId = useId();

  return (
    <div>
      <label htmlFor={selectId} className="mb-2 block text-xs text-muted-foreground">
        Category
      </label>
      <Select
        id={selectId}
        value={selected ?? ""}
        onChange={(event) => {
          if (isLookCategory(event.target.value)) onSelect(event.target.value);
        }}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      >
        <option value="" disabled>
          Choose a category
        </option>
        {LOOK_CATEGORY_VALUES.map((category) => (
          <option key={category} value={category}>
            {LOOK_CATEGORY_LABEL[category]}
          </option>
        ))}
      </Select>
      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};
