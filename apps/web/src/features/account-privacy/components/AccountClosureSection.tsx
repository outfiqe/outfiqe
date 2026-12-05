"use client";

import {
  Button,
  ConfirmModal,
  FormBanner,
  Label,
  Skeleton,
  Textarea,
} from "@outfiqe/design-system";
import { useId, useState } from "react";

import { LoadErrorNotice } from "@/shared/components/LoadErrorNotice";
import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import { useClosureRequest } from "../hooks/useClosureRequest";
import { PrivacySection } from "./PrivacySection";

const REASON_MAX_LENGTH = 1_000;

export const AccountClosureSection = () => {
  const reasonId = useId();
  const { closureRequest, requestClosure, cancelClosure } = useClosureRequest();
  const [reason, setReason] = useState("");
  const [isConfirming, setIsConfirming] = useState(false);
  const { data: latestRequest, isPending, isError, refetch } = closureRequest;
  const pendingRequest = latestRequest?.status === "PENDING" ? latestRequest : null;

  const submitClosureRequest = () => {
    requestClosure.mutate(reason.trim() || undefined, {
      onSettled: () => setIsConfirming(false),
    });
  };

  return (
    <PrivacySection
      title="Close your account"
      description="Our team reviews each closure request before the account is closed."
    >
      {isPending && <Skeleton className="h-20 w-full rounded-xl" />}
      {isError && (
        <LoadErrorNotice
          message="We couldn't load your closure request."
          onRetry={() => void refetch()}
        />
      )}
      {requestClosure.isError && <FormBanner>{requestClosure.error.message}</FormBanner>}
      {cancelClosure.isError && <FormBanner>{cancelClosure.error.message}</FormBanner>}

      {pendingRequest && (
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

      {!isPending && !isError && !pendingRequest && (
        <>
          <Label htmlFor={reasonId}>Reason (optional)</Label>
          <Textarea
            id={reasonId}
            value={reason}
            maxLength={REASON_MAX_LENGTH}
            onChange={(event) => setReason(event.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => setIsConfirming(true)}
          >
            Request account closure
          </Button>
        </>
      )}

      <ConfirmModal
        open={isConfirming}
        title="Request account closure?"
        description="Once the closure is completed you won't be able to sign in. You can cancel the request while it is still waiting."
        confirmLabel="Send request"
        destructive
        isPending={requestClosure.isPending}
        onConfirm={submitClosureRequest}
        onCancel={() => setIsConfirming(false)}
      />
    </PrivacySection>
  );
};
