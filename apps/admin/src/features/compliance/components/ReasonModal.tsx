import { Button, FormBanner, Label, Modal, Textarea } from "@outfiqe/design-system";
import { type ReactNode, useId, useState } from "react";

type ReasonModalProps = {
  title: string;
  description: string;
  label: string;
  maxLength: number;
  minLength?: number;
  helpText?: string;
  confirmLabel: string;
  isReasonRequired: boolean;
  isPending: boolean;
  errorMessage: ReactNode;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
};

export const ReasonModal = ({
  title,
  description,
  label,
  maxLength,
  minLength,
  helpText,
  confirmLabel,
  isReasonRequired,
  isPending,
  errorMessage,
  onConfirm,
  onCancel,
}: ReasonModalProps) => {
  const reasonId = useId();
  const problemId = useId();
  const helpId = useId();
  const [reason, setReason] = useState("");
  const [isMissingReasonShown, setIsMissingReasonShown] = useState(false);
  const trimmedReason = reason.trim();
  const isReasonTooShort =
    isReasonRequired && (!trimmedReason || trimmedReason.length < (minLength ?? 0));
  const isReasonMissing = isMissingReasonShown && isReasonTooShort;
  const describedBy = [helpText && helpId, isReasonMissing && problemId].filter(Boolean).join(" ");

  const confirmReason = () => {
    if (isReasonTooShort) {
      setIsMissingReasonShown(true);
      return;
    }
    onConfirm(trimmedReason);
  };

  return (
    <Modal
      open
      onClose={onCancel}
      title={title}
      description={description}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={confirmReason} isLoading={isPending}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {errorMessage && <FormBanner>{errorMessage}</FormBanner>}
        <div className="space-y-1.5">
          <Label htmlFor={reasonId}>{label}</Label>
          <Textarea
            id={reasonId}
            value={reason}
            maxLength={maxLength}
            aria-invalid={isReasonMissing}
            aria-describedby={describedBy || undefined}
            onChange={(event) => setReason(event.target.value)}
          />
          {helpText && (
            <p id={helpId} className="text-xs text-muted-foreground">
              {helpText}
            </p>
          )}
          {isReasonMissing && (
            <p id={problemId} role="alert" className="text-xs font-medium text-destructive">
              {minLength
                ? `Write at least ${minLength} characters to continue.`
                : "Write a short note to continue."}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
};
