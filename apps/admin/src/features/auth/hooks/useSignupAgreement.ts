import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { signupDocumentsApi } from "../api/signupDocumentsApi";

const ACCEPTANCE_MISSING_MESSAGE = "Tick the box to accept before you continue.";

export const useSignupAgreement = () => {
  const {
    data: documents = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["signup-documents"],
    queryFn: signupDocumentsApi.listPublished,
  });
  const documentsKey = documents.map(({ id }) => id).join(",");
  const [acceptedKey, setAcceptedKey] = useState("");
  const [isReminderShown, setIsReminderShown] = useState(false);
  const isRequired = documents.length > 0;
  const hasAccepted = isRequired && acceptedKey === documentsKey;

  return {
    documents,
    isLoading,
    hasLoadFailed: isError,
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
