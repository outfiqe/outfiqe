"use client";

import {
  FilterChip,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Textarea,
} from "@outfiqe/design-system";
import {
  MUSE_CONTENT_EXPERIENCE_MAX_LENGTH,
  MUSE_INTRODUCTION_MAX_LENGTH,
  MUSE_INTRODUCTION_MIN_LENGTH,
  MUSE_PREFERRED_CHANNEL_MAX_LENGTH,
  MUSE_STYLE_INTEREST_MAX,
  MUSE_STYLE_INTERESTS,
  MUSE_WHY_MUSE_MAX_LENGTH,
  MUSE_WHY_MUSE_MIN_LENGTH,
} from "@outfiqe/utils";
import { useFormContext } from "react-hook-form";

import { STYLE_INTERESTS_LABEL_ID } from "../constants/museApplication.constants";
import type { MuseApplicationFormValues } from "../schemas/museApplicationForm.schema";

type CharacterCountProps = {
  text: string;
  minLength?: number;
  maxLength: number;
};

const CharacterCount = ({ text, minLength, maxLength }: CharacterCountProps) => {
  const trimmedLength = text.trim().length;
  const isOverLimit = trimmedLength > maxLength;
  return (
    <FormDescription className={isOverLimit ? "text-destructive" : undefined}>
      {trimmedLength}/{maxLength} characters
      {minLength !== undefined && ` (at least ${minLength})`}
    </FormDescription>
  );
};

export const AboutYouFields = () => {
  const { control, watch } = useFormContext<MuseApplicationFormValues>();

  return (
    <section aria-labelledby="muse-about-heading" className="space-y-4">
      <h2 id="muse-about-heading" className="font-display text-lg font-bold text-foreground">
        About you
      </h2>

      <FormField
        control={control}
        name="introduction"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Tell us about yourself</FormLabel>
            <FormControl>
              <Textarea
                rows={4}
                placeholder="Who are you and how would you describe your style?"
                {...field}
              />
            </FormControl>
            <CharacterCount
              text={watch("introduction")}
              minLength={MUSE_INTRODUCTION_MIN_LENGTH}
              maxLength={MUSE_INTRODUCTION_MAX_LENGTH}
            />
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="whyMuse"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Why do you want to be a muse?</FormLabel>
            <FormControl>
              <Textarea rows={4} {...field} />
            </FormControl>
            <CharacterCount
              text={watch("whyMuse")}
              minLength={MUSE_WHY_MUSE_MIN_LENGTH}
              maxLength={MUSE_WHY_MUSE_MAX_LENGTH}
            />
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="styleInterests"
        render={({ field }) => {
          const chosenStyles = field.value;
          const hasReachedStyleLimit = chosenStyles.length >= MUSE_STYLE_INTEREST_MAX;
          return (
            <FormItem>
              <p
                id={STYLE_INTERESTS_LABEL_ID}
                className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground"
              >
                Your style
              </p>
              <div
                role="group"
                aria-labelledby={STYLE_INTERESTS_LABEL_ID}
                className="flex flex-wrap gap-2"
              >
                {MUSE_STYLE_INTERESTS.map(({ value, label }) => {
                  const isSelected = chosenStyles.includes(value);
                  return (
                    <FilterChip
                      key={value}
                      isSelected={isSelected}
                      disabled={!isSelected && hasReachedStyleLimit}
                      onClick={() =>
                        field.onChange(
                          isSelected
                            ? chosenStyles.filter((chosenStyle) => chosenStyle !== value)
                            : [...chosenStyles, value],
                        )
                      }
                    >
                      {label}
                    </FilterChip>
                  );
                })}
              </div>
              <FormDescription>
                {chosenStyles.length} of {MUSE_STYLE_INTEREST_MAX} chosen. Pick the styles you wear
                most.
              </FormDescription>
              <FormMessage />
            </FormItem>
          );
        }}
      />

      <FormField
        control={control}
        name="contentExperience"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Fashion or content experience (optional)</FormLabel>
            <FormControl>
              <Textarea
                rows={3}
                placeholder="Styling, photography, blogging, modelling..."
                {...field}
              />
            </FormControl>
            <CharacterCount
              text={watch("contentExperience")}
              maxLength={MUSE_CONTENT_EXPERIENCE_MAX_LENGTH}
            />
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="preferredChannel"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Where do you share content most? (optional)</FormLabel>
            <FormControl>
              <Input placeholder="Instagram, TikTok, YouTube..." {...field} />
            </FormControl>
            <CharacterCount
              text={watch("preferredChannel")}
              maxLength={MUSE_PREFERRED_CHANNEL_MAX_LENGTH}
            />
            <FormMessage />
          </FormItem>
        )}
      />
    </section>
  );
};
