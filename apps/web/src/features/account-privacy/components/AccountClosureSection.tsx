"use client";

import {
  Button,
  ConfirmModal,
  FormBanner,
  Label,
  Skeleton,
  Textarea,
} from "@outfiqe/design-system";
import { ACCOUNT_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { PasswordInput } from "@/components/PasswordInput";
import { useAuth } from "@/features/auth";
import { LoadErrorNotice } from "@/shared/components/LoadErrorNotice";
import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import { useClosureRequest } from "../hooks/useClosureRequest";
import { CLOSURE_BLOCKED_CODE, readClosureBlockerMessages } from "../utils/closureBlockers";
import { ClosureBlockedNotice } from "./ClosureBlockedNotice";
import { ClosureExplanation } from "./ClosureExplanation";
import { ClosurePayoutChoice } from "./ClosurePayoutChoice";
import { PrivacySection } from "./PrivacySection";

const REASON_MAX_LENGTH = 1_000;
const FIRST_ACCOUNT_INDEX = 0;
const ACCOUNT_CLOSED_PATH = "/account-closed";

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

const IMMEDIATE_CLOSURE_CONSEQUENCES = [
  `You can reopen within ${ACCOUNT_REOPEN_WINDOW_DAYS} days from the button in the email we send you.`,
  "After that the closure is permanent.",
  "Your order and payment records are kept.",
  "You cannot register again with the same email.",
];

export const AccountClosureSection = () => {
  const reasonId = useId();
  const passwordId = useId();
  const router = useRouter();
  const { logout } = useAuth();
  const { closureRequest, closureOptions, requestClosure, cancelClosure } = useClosureRequest();
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [isConfirming, setIsConfirming] = useState(false);
  const [chosenPayoutAccountId, setChosenPayoutAccountId] = useState<string | null>(null);
  const { data: latestRequest } = closureRequest;
  const pendingRequest = latestRequest?.status === "PENDING" ? latestRequest : null;
  const isPending = closureRequest.isPending || closureOptions.isPending;
  const isError = closureRequest.isError || closureOptions.isError;
  const isImmediate = closureOptions.data?.isImmediate === true;
  const copy = isImmediate ? IMMEDIATE_CLOSURE_COPY : REQUESTED_CLOSURE_COPY;
  const isReady = !isPending && !isError;
  const requiresPassword = closureOptions.data?.requiresPassword === true;
  const isMissingPassword = requiresPassword && !password;
  const isMoneyOwed = closureOptions.data?.isMoneyOwed === true;
  const payoutAccounts = closureOptions.data?.payoutAccounts ?? [];
  const selectedPayoutAccountId =
    chosenPayoutAccountId ?? payoutAccounts[FIRST_ACCOUNT_INDEX]?.id ?? null;
  const isMissingPayoutAccount = isMoneyOwed && !selectedPayoutAccountId;
  const canStartClosure = isReady && (isImmediate || !pendingRequest);

  const { error: closureError } = requestClosure;
  const blockerMessages =
    closureError?.code === CLOSURE_BLOCKED_CODE
      ? readClosureBlockerMessages(closureError.details)
      : [];

  const retryLoading = () => {
    void closureRequest.refetch();
    void closureOptions.refetch();
  };

  const signOutClosedAccount = async () => {
    await Promise.allSettled([logout()]);
    router.replace(ACCOUNT_CLOSED_PATH);
  };

  const submitClosureRequest = () => {
    requestClosure.mutate(
      {
        reason: reason.trim() || undefined,
        password: password || undefined,
        payoutBankAccountId: (isMoneyOwed && selectedPayoutAccountId) || undefined,
      },
      {
        onSuccess: ({ status }) => {
          if (status === "COMPLETED") void signOutClosedAccount();
        },
        onSettled: () => setIsConfirming(false),
      },
    );
  };

  return (
    <PrivacySection title="Close your account" description={copy.description}>
      {isPending && <Skeleton className="h-20 w-full rounded-xl" />}
      {isError && (
        <LoadErrorNotice message="We couldn't load your closure request." onRetry={retryLoading} />
      )}
      {blockerMessages.length > 0 && <ClosureBlockedNotice reasonMessages={blockerMessages} />}
      {closureError && blockerMessages.length === 0 && (
        <FormBanner>{closureError.message}</FormBanner>
      )}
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
          <ClosureExplanation isMoneyOwed={isMoneyOwed} />
          <Label htmlFor={reasonId}>Reason (optional)</Label>
          <Textarea
            id={reasonId}
            value={reason}
            maxLength={REASON_MAX_LENGTH}
            onChange={(event) => setReason(event.target.value)}
          />
          {isMoneyOwed && (
            <ClosurePayoutChoice
              accounts={payoutAccounts}
              selectedAccountId={selectedPayoutAccountId}
              onSelect={setChosenPayoutAccountId}
            />
          )}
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
            disabled={isMissingPassword || isMissingPayoutAccount}
            onClick={() => setIsConfirming(true)}
          >
            {copy.openButton}
          </Button>
        </>
      )}

      <ConfirmModal
        open={isConfirming}
        title={copy.confirmTitle}
        description={
          isImmediate
            ? undefined
            : "Once the closure is completed you won't be able to sign in. You can cancel the request while it is still waiting."
        }
        confirmLabel={copy.confirmLabel}
        destructive
        isPending={requestClosure.isPending}
        onConfirm={submitClosureRequest}
        onCancel={() => setIsConfirming(false)}
      >
        {isImmediate && (
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {IMMEDIATE_CLOSURE_CONSEQUENCES.map((consequence) => (
              <li key={consequence}>{consequence}</li>
            ))}
          </ul>
        )}
      </ConfirmModal>
    </PrivacySection>
  );
};
