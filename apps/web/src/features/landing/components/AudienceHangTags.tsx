"use client";

import { Button } from "@outfiqe/design-system";

import { AUDIENCE_CHOICES, type AudienceChoice } from "@/shared/components/AudienceFilter";
import { cn } from "@/shared/lib/cn";

type AudienceHangTagsProps = {
  value: AudienceChoice;
  onChange: (audience: AudienceChoice) => void;
};

const TAG_SHAPE_CLASS_NAME =
  "rounded-b-lg [clip-path:polygon(22%_0,78%_0,100%_0.8125rem,100%_100%,0_100%,0_0.8125rem)]";

const SWING_CLASS_NAME =
  "duration-500 ease-[cubic-bezier(0.3,1.6,0.5,1)] motion-reduce:transition-none";

export const AudienceHangTags = ({ value, onChange }: AudienceHangTagsProps) => (
  <div
    role="group"
    aria-label="Show clothing for"
    className="light-surface relative flex h-[5.5rem] w-full shrink-0 items-start gap-2 px-2 sm:w-auto sm:gap-3 sm:px-2.5"
  >
    <span
      aria-hidden
      className="absolute inset-x-0 top-0 z-10 h-1.5 rounded-full bg-linear-to-b from-border via-muted-foreground/80 to-muted-foreground"
    />
    {AUDIENCE_CHOICES.map((choice) => {
      const isSelected = choice.value === value;

      return (
        <Button
          key={choice.value}
          variant="ghost"
          aria-pressed={isSelected}
          onClick={() => {
            if (!isSelected) onChange(choice.value);
          }}
          className={cn(
            "relative block h-auto min-w-0 flex-1 origin-top rounded-lg p-0 pt-3.5 drop-shadow-sm transition-transform hover:rotate-0 hover:bg-transparent sm:min-w-[4.75rem] sm:flex-none",
            SWING_CLASS_NAME,
            isSelected ? "rotate-0" : "odd:rotate-[2.5deg] even:-rotate-3",
          )}
        >
          <span
            className={cn(
              "relative block h-[3.375rem] px-1 pt-[1.375rem] text-center text-sm font-bold transition-transform sm:px-3.5 sm:text-[15px]",
              TAG_SHAPE_CLASS_NAME,
              SWING_CLASS_NAME,
              isSelected
                ? "translate-y-[0.6875rem] bg-primary text-primary-foreground"
                : "bg-card text-foreground dark:bg-background",
            )}
          >
            <span
              aria-hidden
              className="absolute left-1/2 top-[0.4375rem] size-2.5 -translate-x-1/2 rounded-full bg-primary-foreground"
            />
            {choice.label}
          </span>
          <span
            aria-hidden
            className={cn(
              "absolute left-1/2 top-0 w-0.5 -translate-x-1/2 bg-muted-foreground transition-[height] dark:bg-border",
              SWING_CLASS_NAME,
              isSelected ? "h-[2.3125rem]" : "h-[1.625rem]",
            )}
          />
        </Button>
      );
    })}
  </div>
);
