"use client";

import { Button } from "@outfiqe/design-system";
import {
  PRODUCT_AUDIENCE_LABEL,
  PRODUCT_AUDIENCE_VALUES,
  type ProductAudience,
} from "@outfiqe/utils";

import { cn } from "@/shared/lib/cn";

export const ALL_AUDIENCES = "ALL";

export type AudienceChoice = ProductAudience | typeof ALL_AUDIENCES;

const AUDIENCE_CHOICES: { value: AudienceChoice; label: string }[] = [
  { value: ALL_AUDIENCES, label: "All" },
  ...PRODUCT_AUDIENCE_VALUES.map((audience) => ({
    value: audience,
    label: PRODUCT_AUDIENCE_LABEL[audience],
  })),
];

type AudienceFilterProps = {
  value: AudienceChoice;
  onChange: (audience: AudienceChoice) => void;
  className?: string;
};

export const AudienceFilter = ({ value, onChange, className }: AudienceFilterProps) => (
  <div
    role="group"
    aria-label="Show clothing for"
    className={cn("inline-flex shrink-0 rounded-full border border-border p-1", className)}
  >
    {AUDIENCE_CHOICES.map((choice) => {
      const isSelected = choice.value === value;

      return (
        <Button
          key={choice.value}
          variant="ghost"
          size="sm"
          aria-pressed={isSelected}
          onClick={() => {
            if (!isSelected) onChange(choice.value);
          }}
          className={cn(
            "rounded-full px-3 font-medium sm:px-4",
            isSelected
              ? "bg-foreground text-background hover:bg-foreground hover:text-background"
              : "text-muted-foreground hover:bg-transparent hover:text-foreground",
          )}
        >
          {choice.label}
        </Button>
      );
    })}
  </div>
);
