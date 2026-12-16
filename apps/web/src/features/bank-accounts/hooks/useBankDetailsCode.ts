"use client";

import { useApiMutation } from "@outfiqe/hooks";
import { useState } from "react";

import { useResendCooldown } from "@/shared/hooks/useResendCooldown";
import type { ApiClientError } from "@/shared/lib/apiClient";
import { EMAILED_CODE_COOLDOWN_SECONDS, readRetryAfterSeconds } from "@/shared/lib/emailedCode";

import { bankAccountApi } from "../api/bankAccountApi";
import { BANK_DETAILS_CODE_COOLDOWN_ERROR } from "../utils/bankDetailsCode";

export const useBankDetailsCode = () => {
  const sendBankDetailsCode = useApiMutation<void, ApiClientError>({
    mutationFn: bankAccountApi.sendBankDetailsCode,
  });
  const { secondsLeft, startCooldown } = useResendCooldown();
  const [code, setCode] = useState("");
  const [isEnteringCode, setIsEnteringCode] = useState(false);

  const sendCode = (onSent?: () => void) => {
    sendBankDetailsCode.mutate(undefined, {
      onSuccess: () => {
        startCooldown(EMAILED_CODE_COOLDOWN_SECONDS);
        onSent?.();
      },
      onError: ({ code: errorCode, details }) => {
        if (errorCode !== BANK_DETAILS_CODE_COOLDOWN_ERROR) return;
        startCooldown(readRetryAfterSeconds(details));
        onSent?.();
      },
    });
  };

  const requestCode = () =>
    sendCode(() => {
      setCode("");
      setIsEnteringCode(true);
    });

  return {
    code,
    setCode,
    isEnteringCode,
    stopEnteringCode: () => setIsEnteringCode(false),
    requestCode,
    resendCode: () => sendCode(),
    isSendingCode: sendBankDetailsCode.isPending,
    sendCodeError: sendBankDetailsCode.error,
    resendSecondsLeft: secondsLeft,
  };
};
