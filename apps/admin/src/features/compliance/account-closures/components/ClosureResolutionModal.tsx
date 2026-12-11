import { ConfirmModal, FormBanner } from "@outfiqe/design-system";
import { ACCOUNT_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";

import { ReasonModal } from "../../components/ReasonModal";
import { ClosureErrorMessage } from "./ClosureErrorMessage";
import type { ClosureAction, Resolution } from "./closureResolution.types";

const CLOSURE_NOTE_MAX_LENGTH = 1_000;
const LINK_REVOKE_REASON_MAX_LENGTH = 500;
const LINK_VALIDITY_DAYS = 7;

type ClosureResolutionModalProps = {
  resolution: Resolution;
  isPending: boolean;
  error: unknown;
  hasError: boolean;
  onConfirm: (note: string) => void;
  onCancel: () => void;
};

const unhandledAction = (action: never): never => {
  throw new Error(`Unhandled closure action: ${String(action)}`);
};

const describeReasonAction = (action: Exclude<ClosureAction, "issueLink">, name: string) => {
  switch (action) {
    case "complete":
      return {
        title: `Close the account of ${name}?`,
        description: `The person is signed out and their records are kept. An active account gets an email that can reopen it within ${ACCOUNT_REOPEN_WINDOW_DAYS} days; a suspended or banned account does not.`,
        label: "Note",
        maxLength: CLOSURE_NOTE_MAX_LENGTH,
        confirmLabel: "Close account",
        isReasonRequired: true,
      };
    case "cancel":
      return {
        title: `Cancel the request from ${name}?`,
        description: "The account stays open.",
        label: "Note (optional)",
        maxLength: CLOSURE_NOTE_MAX_LENGTH,
        confirmLabel: "Confirm cancellation",
        isReasonRequired: false,
      };
    case "revokeLink":
      return {
        title: `Revoke the bank details link for ${name}?`,
        description: "The link stops working straight away. You can send a new one later.",
        label: "Reason",
        maxLength: LINK_REVOKE_REASON_MAX_LENGTH,
        confirmLabel: "Revoke link",
        isReasonRequired: true,
      };
    default:
      return unhandledAction(action);
  }
};

export const ClosureResolutionModal = ({
  resolution,
  isPending,
  error,
  hasError,
  onConfirm,
  onCancel,
}: ClosureResolutionModalProps) => {
  const { kind, request } = resolution;
  const errorMessage = hasError ? <ClosureErrorMessage error={error} /> : null;

  if (kind === "issueLink") {
    return (
      <ConfirmModal
        open
        title={`Email a bank details link to ${request.user.name}?`}
        description={`They get a link that works once and expires in ${LINK_VALIDITY_DAYS} days. Any earlier link stops working.`}
        confirmLabel="Send link"
        pendingLabel="Sending…"
        isPending={isPending}
        onConfirm={() => onConfirm("")}
        onCancel={onCancel}
      >
        {errorMessage && <FormBanner>{errorMessage}</FormBanner>}
      </ConfirmModal>
    );
  }

  return (
    <ReasonModal
      {...describeReasonAction(kind, request.user.name)}
      isPending={isPending}
      errorMessage={errorMessage}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
};
