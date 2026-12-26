import { Input } from "@outfiqe/design-system";
import type { FitRangeDraft } from "@outfiqe/utils";
import { type Ref, useId } from "react";

const FIT_RANGE_FIELDS: { key: keyof FitRangeDraft; label: string; placeholder: string }[] = [
  { key: "minHeightCm", label: "Shortest height (cm)", placeholder: "160" },
  { key: "maxHeightCm", label: "Tallest height (cm)", placeholder: "170" },
  { key: "minWeightKg", label: "Lightest weight (kg)", placeholder: "55" },
  { key: "maxWeightKg", label: "Heaviest weight (kg)", placeholder: "65" },
];

const FIRST_FIELD_POSITION = 0;

type FitRangeInputsProps = {
  sizeLabel: string;
  value: FitRangeDraft;
  problem: string | null;
  onChange: (nextFitRange: FitRangeDraft) => void;
  firstInputRef?: Ref<HTMLInputElement>;
};

export const FitRangeInputs = ({
  sizeLabel,
  value,
  problem,
  onChange,
  firstInputRef,
}: FitRangeInputsProps) => {
  const problemId = useId();

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {FIT_RANGE_FIELDS.map(({ key, label, placeholder }, position) => (
          <label key={key} className="flex flex-col justify-end text-xs text-muted-foreground">
            {label}
            <Input
              ref={position === FIRST_FIELD_POSITION ? firstInputRef : undefined}
              inputMode="numeric"
              autoComplete="off"
              aria-label={`${label} for size ${sizeLabel}`}
              aria-invalid={problem !== null}
              aria-describedby={problem ? problemId : undefined}
              placeholder={placeholder}
              className="mt-1 h-9"
              value={value[key]}
              onChange={(event) => onChange({ ...value, [key]: event.target.value })}
            />
          </label>
        ))}
      </div>
      {problem && (
        <p id={problemId} className="mt-1.5 text-xs text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
};
