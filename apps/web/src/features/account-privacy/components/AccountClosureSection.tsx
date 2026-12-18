"use client";

import { Button, Checkbox, FormBanner, Label, Skeleton, Textarea } from "@outfiqe/design-system";
import { ACCOUNT_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { PasswordInput } from "@/components/PasswordInput";
import { useAuth } from "@/features/auth";
import { EmailedCodeModal } from "@/shared/components/EmailedCodeModal";
import { LoadErrorNotice } from "@/shared/components/LoadErrorNotice";
import { useResendCooldown } from "@/shared/hooks/useResendCooldown";
import { EMAILED_CODE_COOLDOWN_SECONDS, readRetryAfterSeconds } from "@/shared/lib/emailedCode";
import { formatRupees } from "@/shared/lib/formatRupees";
import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import { useClosureRequest } from "../hooks/useClosureRequest";
import { CLOSURE_BLOCKED_CODE, readClosureBlockers } from "../utils/closureBlockers";
import { CLOSURE_CODE_COOLDOWN_ERROR, isClosureCodeErrorCode } from "../utils/closureCode";
import { ClosureBlockedNotice } from "./ClosureBlockedNotice";
import { ClosureExplanation } from "./ClosureExplanation";
import { PrivacySection } from "./PrivacySection";

const REASON_MAX_LENGTH = 1_000;
const ACCOUNT_CLOSED_PATH = "/account-closed";

const CODE_EMAILED_DESCRIPTION =
  "We emailed you a 6-digit code. Enter it to confirm. It expires in 10 minutes.";

const IMMEDIATE_CLOSURE_COPY = {
  description: `Your account closes straight away. You can reopen it within ${ACCOUNT_REOPEN_WINDOW_DAYS} days.`,
  openButton: "Close my account",
  confirmTitle: "Close your account?",
  confirmLabel: "Close account",
};

const REQUESTED_CLOSURE_COPY = {
  description: "Our team reviews each closure request before the account is closed.",
  openButton: "Request account closure",
  confirmTitle: "Request account closure?",
  confirmLabel: "Send request",
};

const REQUESTED_CLOSURE_MODAL_NOTE =
  "Once the closure is completed you won't be able to sign in. You can cancel the request while it is still waiting.";

const HELD_EARNINGS_SENTENCE =
  "If you earn commission, earnings from new orders are held while this request is open. If you cancel it, they carry on as normal. If your account closes, they are not paid.";

const forfeitCheckboxLabel = (amount: number, minimumWithdrawal: number) =>
  `I give up my balance of ${formatRupees(amount)} (below the ${formatRupees(minimumWithdrawal)} withdrawal minimum)`;

const FORFEIT_EXPLANATION =
  "Outfiqe keeps this balance and it can't be recovered, even if you reopen your account. Your account closes straight away, without staff review.";

const smallBalancePayoutSentence = (amount: number) =>
  `You have ${formatRupees(amount)} left, which is below the minimum withdrawal. We'll review your request, pay it to your verified bank account and then close your account.`;

const IMMEDIATE_CLOSURE_CONSEQUENCES = [
  `You can reopen within ${ACCOUNT_REOPEN_WINDOW_DAYS} days from the button in the email we send you.`,
  "After that the closure is permanent.",
  "Your order and payment records are kept.",
  "You cannot register again with the same email.",
];

export const AccountClosureSection = () => {
  const reasonId = useId();
  const passwordId = useId();
  const forfeitId = useId();
  const router = useRouter();
  const { logout } = useAuth();
  const { closureRequest, closureOptions, sendClosureCode, requestClosure, cancelClosure } =
    useClosureRequest();
  const { secondsLeft, startCooldown } = useResendCooldown();
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [isEnteringCode, setIsEnteringCode] = useState(false);
  const [isForfeitChecked, setIsForfeitChecked] = useState(false);
  const { data: latestRequest } = closureRequest;
  const pendingRequest = latestRequest?.status === "PENDING" ? latestRequest : null;
  const isPending = closureRequest.isPending || closureOptions.isPending;
  const isError = closureRequest.isError || closureOptions.isError;
  const smallBalance = closureOptions.data?.smallBalance ?? null;
  const canForfeitSmallBalance = smallBalance?.canForfeit === true;
  const isForfeiting = isForfeitChecked && canForfeitSmallBalance;
  const isImmediate = closureOptions.data?.closureRoute === "IMMEDIATE" || isForfeiting;
  const copy = isImmediate ? IMMEDIATE_CLOSURE_COPY : REQUESTED_CLOSURE_COPY;
  const isReady = !isPending && !isError;
  const requiresPassword = closureOptions.data?.requiresPassword === true;
  const isMissingPassword = requiresPassword && !password;
  const canStartClosure = isReady && (isImmediate || !pendingRequest);

  const { error: closureError } = requestClosure;
  const { error: sendCodeError } = sendClosureCode;
  const isCodeError = isClosureCodeErrorCode(closureError?.code);
  const blockers =
    closureError?.code === CLOSURE_BLOCKED_CODE ? readClosureBlockers(closureError.details) : [];
  const smallBalanceAmount = smallBalance?.amount;
  const inlineClosureError = isCodeError ? null : closureError;

  const retryLoading = () => {
    void closureRequest.refetch();
    void closureOptions.refetch();
  };

  const signOutClosedAccount = async () => {
    await Promise.allSettled([logout()]);
    router.replace(ACCOUNT_CLOSED_PATH);
  };

  const sendCode = (onSent?: () => void) => {
    sendClosureCode.mutate(
      { password: password || undefined },
      {
        onSuccess: () => {
          startCooldown(EMAILED_CODE_COOLDOWN_SECONDS);
          onSent?.();
        },
        onError: ({ code: errorCode, details }) => {
          if (errorCode !== CLOSURE_CODE_COOLDOWN_ERROR) return;
          startCooldown(readRetryAfterSeconds(details));
          onSent?.();
        },
      },
    );
  };

  const startClosure = () => {
    requestClosure.reset();
    sendCode(() => {
      setCode("");
      setIsEnteringCode(true);
    });
  };

  const submitClosureRequest = () => {
    requestClosure.mutate(
      {
        reason: reason.trim() || undefined,
        code,
        forfeitSmallBalance: isForfeiting || undefined,
      },
      {
        onSuccess: ({ status }) => {
          setIsEnteringCode(false);
          if (status === "COMPLETED") void signOutClosedAccount();
        },
        onError: ({ code: errorCode }) => {
          if (!isClosureCodeErrorCode(errorCode)) setIsEnteringCode(false);
        },
      },
    );
  };

  return (
    <PrivacySection title="Close your account" description={copy.description}>
      {isPending && <Skeleton className="h-20 w-full rounded-xl" />}
      {isError && (
        <LoadErrorNotice message="We couldn't load your closure request." onRetry={retryLoading} />
      )}
      {blockers.length > 0 && <ClosureBlockedNotice blockers={blockers} />}
      {inlineClosureError && blockers.length === 0 && (
        <FormBanner>{inlineClosureError.message}</FormBanner>
      )}
      {sendCodeError && !isEnteringCode && <FormBanner>{sendCodeError.message}</FormBanner>}
      {cancelClosure.isError && <FormBanner>{cancelClosure.error.message}</FormBanner>}

      {isReady && pendingRequest && (
        <div className="rounded-xl border border-border bg-card p-4 text-sm">
          <p className="font-medium text-foreground">Your closure request is waiting for review.</p>
          <p className="mt-1 text-muted-foreground">
            Sent {formatNepalDate(pendingRequest.requestedAt)}. Confirmation code:{" "}
            <span className="font-mono break-all text-foreground">
              {pendingRequest.confirmationCode}
            </span>
          </p>
          {smallBalanceAmount !== undefined && (
            <p className="mt-2 text-muted-foreground">
              {`We'll pay the ${formatRupees(smallBalanceAmount)} you have left to your verified bank account, then close your account.`}
            </p>
          )}
          <p className="mt-2 text-muted-foreground">{HELD_EARNINGS_SENTENCE}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            disabled={cancelClosure.isPending}
            isLoading={cancelClosure.isPending}
            onClick={() => cancelClosure.mutate()}
          >
            Cancel my request
          </Button>
        </div>
      )}

      {canStartClosure && (
        <>
          <ClosureExplanation />
          {smallBalance && !isForfeiting && (
            <p className="mb-4 rounded-xl border border-border bg-card p-4 text-sm text-foreground">
              {smallBalancePayoutSentence(smallBalance.amount)}
            </p>
          )}
          {smallBalance && canForfeitSmallBalance && (
            <div className="mb-4 flex items-start gap-3 rounded-xl border border-border bg-card p-4">
              <Checkbox
                id={forfeitId}
                className="mt-0.5"
                checked={isForfeitChecked}
                onChange={(event) => setIsForfeitChecked(event.target.checked)}
              />
              <div className="text-sm">
                <Label htmlFor={forfeitId}>
                  {forfeitCheckboxLabel(smallBalance.amount, smallBalance.minimumWithdrawal)}
                </Label>
                <p className="mt-1 text-muted-foreground">{FORFEIT_EXPLANATION}</p>
              </div>
            </div>
          )}
          <Label htmlFor={reasonId}>Reason (optional)</Label>
          <Textarea
            id={reasonId}
            value={reason}
            maxLength={REASON_MAX_LENGTH}
            onChange={(event) => setReason(event.target.value)}
          />
          {requiresPassword && (
            <div className="mt-3">
              <Label htmlFor={passwordId}>Current password</Label>
              <PasswordInput
                id={passwordId}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            disabled={isMissingPassword || sendClosureCode.isPending}
            isLoading={sendClosureCode.isPending}
            onClick={startClosure}
          >
            {copy.openButton}
          </Button>
        </>
      )}

      <EmailedCodeModal
        isDestructive
        open={isEnteringCode}
        title={copy.confirmTitle}
        description={CODE_EMAILED_DESCRIPTION}
        confirmLabel={copy.confirmLabel}
        code={code}
        errorMessage={
          isCodeError ? (closureError?.message ?? null) : (sendCodeError?.message ?? null)
        }
        isSubmitting={requestClosure.isPending}
        isResending={sendClosureCode.isPending}
        resendSecondsLeft={secondsLeft}
        onCodeChange={setCode}
        onSubmit={submitClosureRequest}
        onResend={() => {
          requestClosure.reset();
          sendCode();
        }}
        onCancel={() => setIsEnteringCode(false)}
      >
        {isImmediate ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {IMMEDIATE_CLOSURE_CONSEQUENCES.map((consequence) => (
              <li key={consequence}>{consequence}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{REQUESTED_CLOSURE_MODAL_NOTE}</p>
        )}
      </EmailedCodeModal>
    </PrivacySection>
  );
};
