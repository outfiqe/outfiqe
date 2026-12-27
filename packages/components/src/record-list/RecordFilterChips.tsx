import { FilterChip } from "@outfiqe/design-system";

import type { RecordFilterOption } from "./recordList.types";
import { formatFilterCount } from "./recordList.utils";

type RecordFilterChipsProps<TValue extends string> = {
  label: string;
  options: readonly RecordFilterOption<TValue>[];
  value: TValue;
  onChange: (value: TValue) => void;
};

export const RecordFilterChips = <TValue extends string>({
  label,
  options,
  value: selectedValue,
  onChange,
}: RecordFilterChipsProps<TValue>) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {options.map(({ value, label: optionLabel, count }) => (
      <FilterChip key={value} isSelected={value === selectedValue} onClick={() => onChange(value)}>
        {optionLabel}
        {count ? ` (${formatFilterCount(count)})` : ""}
      </FilterChip>
    ))}
  </div>
);
