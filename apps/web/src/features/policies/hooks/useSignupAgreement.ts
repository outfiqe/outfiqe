"use client";

import type { PolicyDocumentType } from "@outfiqe/types";
import { useState } from "react";

import { SIGNUP_DOCUMENT_TYPES } from "../constants/policyDocuments";
import { useCurrentPolicies } from "./useCurrentPolicies";

const ACCEPTANCE_MISSING_MESSAGE = "Tick the box to accept before you continue.";

export const useSignupAgreement = (
  documentTypes: readonly PolicyDocumentType[] = SIGNUP_DOCUMENT_TYPES,
) => {
  const { data: currentVersions = [], refetch } = useCurrentPolicies();
  const documents = currentVersions.filter(({ documentType }) =>
    documentTypes.includes(documentType),
  );
  const documentsKey = documents.map(({ id }) => id).join(",");
  const [acceptedKey, setAcceptedKey] = useState("");
  const [isReminderShown, setIsReminderShown] = useState(false);
  const isRequired = documents.length > 0;
  const hasAccepted = isRequired && acceptedKey === documentsKey;

  return {
    documents,
    hasAccepted,
    errorMessage: isReminderShown && !hasAccepted ? ACCEPTANCE_MISSING_MESSAGE : undefined,
    acceptedPolicyVersionIds: hasAccepted ? documents.map(({ id }) => id) : undefined,
    changeAcceptance: (isChecked: boolean) => setAcceptedKey(isChecked ? documentsKey : ""),
    confirmAcceptance: (): boolean => {
      const canContinue = !isRequired || hasAccepted;
      setIsReminderShown(!canContinue);
      return canContinue;
    },
    refreshDocuments: () => void refetch(),
  };
};

export type SignupAgreement = ReturnType<typeof useSignupAgreement>;
