"use client";

import { Button, FormBanner, Input } from "@outfiqe/design-system";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useId, useState } from "react";

import { useAuth } from "@/features/auth/context/AuthContext";
import { AuthErrorCode, getAuthErrorMessage } from "@/features/auth/utils/authErrors";
import { SignupAgreementField } from "@/features/policies/components/SignupAgreementField";
import { SHOPPER_SIGNUP_DOCUMENT_TYPES } from "@/features/policies/constants/policyDocuments";
import { useSignupAgreement } from "@/features/policies/hooks/useSignupAgreement";
import { handleFieldSchema } from "@/features/users/api/userProfileSchemas";
import { useHandleAvailability } from "@/features/users/hooks/useHandleAvailability";
import { useDelayedPending } from "@/shared/hooks/useDelayedPending";
import { ApiClientError } from "@/shared/lib/apiClient";

import { ACCOUNT_SETUP_NEXT_PARAM } from "../constants/accountSetup";
import { useCompleteAccountSetup } from "../hooks/useCompleteAccountSetup";
import { resolveAccountSetupDestination } from "../utils/accountSetupPaths";

const NAME_MAX_LENGTH = 100;

enum SetupStep {
  PROFILE = "PROFILE",
  AGREEMENTS = "AGREEMENTS",
}

const STEP_NUMBER: Record<SetupStep, number> = {
  [SetupStep.PROFILE]: 1,
  [SetupStep.AGREEMENTS]: 2,
};
const TOTAL_STEPS = Object.keys(STEP_NUMBER).length;

const HANDLE_STATUS_MESSAGES = {
  checking: "Checking availability…",
  available: "Username is available",
  taken: "That username is already taken",
  invalid: "3-20 characters, start with a letter, lowercase letters, numbers and underscores only",
} as const;

export const AccountSetupFlow = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state, updateUser } = useAuth();
  const completeSetup = useCompleteAccountSetup();
  const showPending = useDelayedPending(completeSetup.isPending);
  const agreement = useSignupAgreement(SHOPPER_SIGNUP_DOCUMENT_TYPES);
  const nameInputId = useId();
  const handleInputId = useId();
  const handleStatusId = useId();

  const currentHandle = state.user?.handle ?? "";
  const [step, setStep] = useState(SetupStep.PROFILE);
  const [name, setName] = useState(state.user?.name ?? "");
  const [draftHandle, setDraftHandle] = useState(currentHandle);

  const handleAvailability = useHandleAvailability(draftHandle, currentHandle);
  const normalizedHandle = draftHandle.trim().toLowerCase();
  const isNameValid = name.trim().length > 0 && name.trim().length <= NAME_MAX_LENGTH;
  const isHandleFormatValid = handleFieldSchema.safeParse(draftHandle).success;
  const isHandleUsable =
    isHandleFormatValid &&
    (normalizedHandle === currentHandle || handleAvailability === "available");
  const canContinue = isNameValid && isHandleUsable;
  const handleStatusMessage =
    handleAvailability === "idle" ? null : HANDLE_STATUS_MESSAGES[handleAvailability];
  const isHandleProblem = handleAvailability === "taken" || handleAvailability === "invalid";

  const errorCode = completeSetup.error?.code;
  const isHandleTakenError = errorCode === AuthErrorCode.HANDLE_TAKEN;

  const continueToAgreements = (event: FormEvent) => {
    event.preventDefault();
    if (!canContinue) return;
    completeSetup.reset();
    setStep(SetupStep.AGREEMENTS);
  };

  const finishSetup = async (event: FormEvent) => {
    event.preventDefault();
    if (!agreement.confirmAcceptance()) return;
    const { acceptedPolicyVersionIds } = agreement;
    if (!acceptedPolicyVersionIds) return;

    try {
      await completeSetup.mutateAsync({
        name: name.trim(),
        handle: normalizedHandle,
        acceptedPolicyVersionIds,
      });
      router.replace(resolveAccountSetupDestination(searchParams.get(ACCOUNT_SETUP_NEXT_PARAM)));
    } catch (error) {
      if (!(error instanceof ApiClientError)) return;
      if (error.code === AuthErrorCode.HANDLE_TAKEN) setStep(SetupStep.PROFILE);
      if (error.code === AuthErrorCode.AGREEMENT_REQUIRED) agreement.refreshDocuments();
      if (error.code === AuthErrorCode.ACCOUNT_SETUP_ALREADY_COMPLETE) {
        updateUser({ accountSetupRequired: false });
        router.replace(resolveAccountSetupDestination(searchParams.get(ACCOUNT_SETUP_NEXT_PARAM)));
      }
    }
  };

  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Step {STEP_NUMBER[step]} of {TOTAL_STEPS}
      </p>

      {step === SetupStep.PROFILE ? (
        <form onSubmit={continueToAgreements} noValidate>
          <h1 className="mt-1 font-display text-[28px] font-bold text-foreground">Your profile</h1>
          <p className="mt-2.5 text-sm text-muted-foreground">
            Confirm how you will appear on Outfiqe. You can change this later.
          </p>

          {isHandleTakenError && (
            <FormBanner className="mt-4">{getAuthErrorMessage(errorCode)}</FormBanner>
          )}

          <div className="mt-6">
            <label htmlFor={nameInputId} className="mb-1.5 block text-sm font-medium">
              Name
            </label>
            <Input
              id={nameInputId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              maxLength={NAME_MAX_LENGTH}
              aria-invalid={name.length > 0 && !isNameValid}
            />
          </div>

          <div className="mt-4">
            <label htmlFor={handleInputId} className="mb-1.5 block text-sm font-medium">
              Username
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-muted-foreground">
                @
              </span>
              <Input
                id={handleInputId}
                value={draftHandle}
                onChange={(event) => setDraftHandle(event.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={isHandleProblem}
                aria-describedby={handleStatusId}
                className="pl-7"
              />
            </div>
            <p
              id={handleStatusId}
              role="status"
              className={
                isHandleProblem
                  ? "mt-1.5 text-[13px] text-destructive"
                  : "mt-1.5 text-[13px] text-muted-foreground"
              }
            >
              {handleStatusMessage}
            </p>
          </div>

          <Button type="submit" className="mt-6 w-full" disabled={!canContinue}>
            Continue
          </Button>
        </form>
      ) : (
        <form onSubmit={(event) => void finishSetup(event)} noValidate>
          <h1 className="mt-1 font-display text-[28px] font-bold text-foreground">Agreements</h1>
          <p className="mt-2.5 text-sm text-muted-foreground">
            One last step before you start exploring.
          </p>

          {completeSetup.isError && !isHandleTakenError && (
            <FormBanner className="mt-4">{getAuthErrorMessage(errorCode)}</FormBanner>
          )}

          <SignupAgreementField agreement={agreement} />

          <div className="mt-6 flex gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={completeSetup.isPending}
              onClick={() => setStep(SetupStep.PROFILE)}
            >
              Back
            </Button>
            <Button
              type="submit"
              className="flex-1"
              disabled={completeSetup.isPending}
              isLoading={showPending}
            >
              Finish
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};
