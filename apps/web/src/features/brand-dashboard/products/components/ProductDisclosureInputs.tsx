"use client";

import { Input, Label, Textarea } from "@outfiqe/design-system";
import { useId } from "react";
import type { FieldError, UseFormRegisterReturn } from "react-hook-form";

import { DISCLOSURE_FIELDS, type DisclosureFieldName } from "../schemas/productDisclosure.schema";

type ProductDisclosureInputsProps = {
  registerField: (name: DisclosureFieldName) => UseFormRegisterReturn;
  errors: Partial<Record<DisclosureFieldName, FieldError>>;
};

export const ProductDisclosureInputs = ({
  registerField,
  errors,
}: ProductDisclosureInputsProps) => {
  const idPrefix = useId();

  return (
    <fieldset className="space-y-4">
      <legend className="text-sm font-semibold text-foreground">Product details</legend>
      {DISCLOSURE_FIELDS.map(({ name, label, maxLength, isMultiline }) => {
        const inputId = `${idPrefix}-${name}`;
        const errorId = `${inputId}-error`;
        const errorMessage = errors[name]?.message;
        const Control = isMultiline ? Textarea : Input;

        return (
          <div key={name}>
            <Label htmlFor={inputId}>{label}</Label>
            <Control
              id={inputId}
              maxLength={maxLength}
              aria-invalid={Boolean(errorMessage)}
              aria-describedby={errorMessage ? errorId : undefined}
              {...registerField(name)}
            />
            {errorMessage && (
              <p id={errorId} role="alert" className="mt-1.5 text-xs text-destructive">
                {errorMessage}
              </p>
            )}
          </div>
        );
      })}
    </fieldset>
  );
};
