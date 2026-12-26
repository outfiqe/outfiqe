"use client";

import { Checkbox } from "@outfiqe/design-system";
import type { PolicyDocumentType } from "@outfiqe/types";
import { useId } from "react";

import type { SignupAgreement } from "../hooks/useSignupAgreement";
import { PolicyLink, PolicyLinks } from "./PolicyLinks";

const TERMS_LINK_TITLE = "Terms of Use";
const GUIDELINES_LINK_TITLE = "Community Guidelines";
const PRIVACY_LINK_TITLE = "Privacy Policy";

const hasDocument = (documents: { documentType: PolicyDocumentType }[], type: PolicyDocumentType) =>
  documents.some(({ documentType }) => documentType === type);

const ShopperAgreementLabel = () => (
  <>
    I agree to the <PolicyLink documentType="TERMS_OF_SERVICE" title={TERMS_LINK_TITLE} /> and the{" "}
    <PolicyLink documentType="COMMUNITY_GUIDELINES" title={GUIDELINES_LINK_TITLE} />, and I have
    read the <PolicyLink documentType="PRIVACY_POLICY" title={PRIVACY_LINK_TITLE} />.
  </>
);

export const SignupAgreementField = ({ agreement }: { agreement: SignupAgreement }) => {
  const { documents, hasAccepted, errorMessage, changeAcceptance } = agreement;
  const fieldId = useId();
  const errorId = `${fieldId}-error`;

  if (documents.length === 0) return null;

  const isShopperAgreement =
    hasDocument(documents, "TERMS_OF_SERVICE") &&
    hasDocument(documents, "COMMUNITY_GUIDELINES") &&
    hasDocument(documents, "PRIVACY_POLICY");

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
          {isShopperAgreement ? (
            <ShopperAgreementLabel />
          ) : (
            <>
              I have read and agree to the <PolicyLinks documents={documents} />.
            </>
          )}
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
