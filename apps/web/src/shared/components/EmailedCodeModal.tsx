"use client";

import { Button, FormBanner, Input, Label, Modal } from "@outfiqe/design-system";
import { type ReactNode, useId } from "react";

import { EMAILED_CODE_LENGTH, keepOnlyCodeDigits } from "@/shared/lib/emailedCode";

type EmailedCodeModalProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  isDestructive?: boolean;
  code: string;
  errorMessage: string | null;
  isSubmitting: boolean;
  isResending: boolean;
  resendSecondsLeft: number;
  onCodeChange: (code: string) => void;
  onSubmit: () => void;
  onResend: () => void;
  onCancel: () => void;
  children?: ReactNode;
};

const NO_WAIT = 0;
const DESTRUCTIVE_CONFIRM_CLASS_NAME = "bg-destructive text-white hover:bg-destructive/90";

export const EmailedCodeModal = ({
  open,
  title,
  description,
  confirmLabel,
  isDestructive = false,
  code,
  errorMessage,
  isSubmitting,
  isResending,
  resendSecondsLeft,
  onCodeChange,
  onSubmit,
  onResend,
  onCancel,
  children = null,
}: EmailedCodeModalProps) => {
  const formId = useId();
  const codeInputId = useId();
  const canSubmit = code.length === EMAILED_CODE_LENGTH && !isSubmitting;
  const isResendWaiting = resendSecondsLeft > NO_WAIT;

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      description={description}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={!canSubmit}
            isLoading={isSubmitting}
            className={isDestructive ? DESTRUCTIVE_CONFIRM_CLASS_NAME : undefined}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) onSubmit();
        }}
      >
        {children}
        {errorMessage && <FormBanner>{errorMessage}</FormBanner>}
        <div>
          <Label htmlFor={codeInputId}>6-digit code</Label>
          <Input
            id={codeInputId}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={EMAILED_CODE_LENGTH}
            value={code}
            aria-invalid={Boolean(errorMessage)}
            onChange={(event) => onCodeChange(keepOnlyCodeDigits(event.target.value))}
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isResendWaiting || isResending || isSubmitting}
          isLoading={isResending}
          onClick={onResend}
        >
          {isResendWaiting ? `Send a new code in ${resendSecondsLeft}s` : "Send a new code"}
        </Button>
      </form>
    </Modal>
  );
};
