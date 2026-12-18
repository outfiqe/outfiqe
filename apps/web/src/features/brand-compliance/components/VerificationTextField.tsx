"use client";

import {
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
};

type VerificationTextFieldProps = VerificationTextFieldConfig & { isLocked: boolean };

export const VerificationTextField = ({
  name,
  label,
  isMultiline = false,
  isLocked,
}: VerificationTextFieldProps) => {
  const { control } = useFormContext<VerificationFormValues>();
  const Control = isMultiline ? Textarea : Input;

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Control {...field} readOnly={isLocked} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
