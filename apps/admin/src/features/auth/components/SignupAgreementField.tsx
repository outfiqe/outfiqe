import { Button, Checkbox } from "@outfiqe/design-system";
import { buildPolicyDocumentPath } from "@outfiqe/utils";
import { Fragment, useId } from "react";

import type { SignupAgreement } from "../hooks/useSignupAgreement";

const WEB_URL = import.meta.env.VITE_WEB_URL ?? "http://localhost:3000";

const DOCUMENT_LINK_LABELS = {
  TERMS_OF_SERVICE: "Terms of service",
  PRIVACY_POLICY: "Privacy policy",
};

export const SignupAgreementField = ({ agreement }: { agreement: SignupAgreement }) => {
  const { documents, hasLoadFailed, hasAccepted, errorMessage } = agreement;
  const fieldId = useId();
  const errorId = `${fieldId}-error`;

  if (hasLoadFailed && documents.length === 0) {
    return (
      <div role="alert" className="space-y-2">
        <p className="text-sm text-destructive">Couldn&apos;t load the documents to accept.</p>
        <Button type="button" variant="outline" size="sm" onClick={agreement.refreshDocuments}>
          Try again
        </Button>
      </div>
    );
  }

  if (documents.length === 0) return null;

  return (
    <div>
      <div className="flex items-start gap-2.5">
        <Checkbox
          id={fieldId}
          checked={hasAccepted}
          required
          aria-invalid={Boolean(errorMessage)}
          aria-describedby={errorMessage ? errorId : undefined}
          onChange={(event) => agreement.changeAcceptance(event.target.checked)}
          className="mt-0.5"
        />
        <label htmlFor={fieldId} className="text-sm text-muted-foreground">
          I have read and agree to the{" "}
          {documents.map(({ id, documentType }, documentIndex) => (
            <Fragment key={id}>
              {documentIndex > 0 && " and "}
              <a
                href={`${WEB_URL}${buildPolicyDocumentPath(documentType)}`}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-foreground underline underline-offset-2"
              >
                {DOCUMENT_LINK_LABELS[documentType]}
              </a>
            </Fragment>
          ))}
          .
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
