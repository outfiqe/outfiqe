"use client";

import {
  cn,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Textarea,
} from "@outfiqe/design-system";
import { useFormContext } from "react-hook-form";

import type { VerificationFormValues } from "../schemas/verification.schema";

export type VerificationTextFieldConfig = {
  name: Exclude<keyof VerificationFormValues, "businessType" | "isVatRegistered">;
  label: string;
  isMultiline?: boolean;
  inputType?: "email" | "tel";
  autoComplete?: string;
};

type VerificationTextFieldProps = VerificationTextFieldConfig & { isLocked: boolean };

export const VerificationTextField = ({
  name,
  label,
  isMultiline = false,
  inputType,
  autoComplete,
  isLocked,
}: VerificationTextFieldProps) => {
  const { control } = useFormContext<VerificationFormValues>();

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("mt-0", isMultiline && "sm:col-span-2")}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            {isMultiline ? (
              <Textarea {...field} readOnly={isLocked} />
            ) : (
              <Input {...field} type={inputType} autoComplete={autoComplete} readOnly={isLocked} />
            )}
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
