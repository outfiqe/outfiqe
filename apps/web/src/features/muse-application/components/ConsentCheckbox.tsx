"use client";

import {
  Checkbox,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@outfiqe/design-system";
import type { ReactNode } from "react";
import { useFormContext } from "react-hook-form";

import type { MuseApplicationFormValues } from "../schemas/museApplicationForm.schema";

type CheckboxFieldName =
  | "profileIsPublic"
  | "profileHasFashionContent"
  | "ownsProfile"
  | "acceptsTerms"
  | "confirmsAccuracy"
  | "confirmsContentRights"
  | "consentsToReview"
  | "marketingOptIn";

type ConsentCheckboxProps = {
  name: CheckboxFieldName;
  label: ReactNode;
  children?: ReactNode;
};

export const ConsentCheckbox = ({ name, label, children }: ConsentCheckboxProps) => {
  const { control } = useFormContext<MuseApplicationFormValues>();

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="mt-3 first:mt-0">
          <div className="flex items-start gap-3">
            <FormControl>
              <Checkbox
                ref={field.ref}
                name={field.name}
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
                onBlur={field.onBlur}
                className="mt-0.5"
              />
            </FormControl>
            <FormLabel className="mb-0 text-sm font-normal normal-case tracking-normal text-foreground">
              {label}
            </FormLabel>
          </div>
          {children}
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
