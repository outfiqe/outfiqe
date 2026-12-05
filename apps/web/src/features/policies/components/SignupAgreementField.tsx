"use client";

import { Checkbox } from "@outfiqe/design-system";
import { useId } from "react";

import type { SignupAgreement } from "../hooks/useSignupAgreement";
import { PolicyLinks } from "./PolicyLinks";

export const SignupAgreementField = ({ agreement }: { agreement: SignupAgreement }) => {
  const { documents, hasAccepted, errorMessage, changeAcceptance } = agreement;
  const fieldId = useId();
  const errorId = `${fieldId}-error`;

  if (documents.length === 0) return null;

  return (
    <div className="mt-4">
      <div className="flex items-start gap-2.5">
        <Checkbox
          id={fieldId}
          checked={hasAccepted}
          required
          aria-invalid={Boolean(errorMessage)}
          aria-describedby={errorMessage ? errorId : undefined}
          onChange={(event) => changeAcceptance(event.target.checked)}
          className="mt-0.5"
        />
        <label htmlFor={fieldId} className="text-sm text-muted-foreground">
          I have read and agree to the <PolicyLinks documents={documents} />.
        </label>
      </div>
      {errorMessage && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-destructive">
          {errorMessage}
        </p>
      )}
    </div>
  );
};
