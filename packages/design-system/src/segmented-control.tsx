"use client";

import { useId } from "react";

import { cn } from "./cn";

export type SegmentedControlOption<Value extends string> = {
  value: Value;
  label: string;
};

export type SegmentedControlProps<Value extends string> = {
  legend: string;
  options: SegmentedControlOption<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
  className?: string;
};

export const SegmentedControl = <Value extends string>({
  legend,
  options,
  value,
  onChange,
  disabled = false,
  className,
}: SegmentedControlProps<Value>) => {
  const groupName = useId();

  return (
    <fieldset className={cn("min-w-0", className)} disabled={disabled}>
      <legend className="mb-2 text-sm font-medium text-foreground">{legend}</legend>
      <div className="inline-flex w-full rounded-lg border border-border bg-muted p-1 sm:w-auto">
        {options.map((option) => {
          const isSelected = value === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                "flex-1 cursor-pointer rounded-md px-4 py-2 text-center text-sm font-medium transition-colors sm:flex-none",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                isSelected
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                type="radio"
                name={groupName}
                value={option.value}
                checked={isSelected}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
};
