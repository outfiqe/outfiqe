import { Button, Modal } from "@outfiqe/design-system";
import { MUSE_REVIEW_MESSAGE_MAX_LENGTH, MUSE_REVIEW_MESSAGE_MIN_LENGTH } from "@outfiqe/utils";
import { useState } from "react";

import { LimitedTextarea } from "./LimitedTextarea";

type ReviewReasonModalProps = {
  title: string;
  description: string;
  label: string;
  confirmLabel: string;
  isPending: boolean;
  onConfirm: (text: string) => void;
  onCancel: () => void;
};

const TOO_SHORT_MESSAGE = `Write at least ${MUSE_REVIEW_MESSAGE_MIN_LENGTH} characters.`;

export const ReviewReasonModal = ({
  title,
  description,
  label,
  confirmLabel,
  isPending,
  onConfirm,
  onCancel,
}: ReviewReasonModalProps) => {
  const [text, setText] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const submit = () => {
    const trimmedText = text.trim();
    if (trimmedText.length < MUSE_REVIEW_MESSAGE_MIN_LENGTH) {
      setErrorMessage(TOO_SHORT_MESSAGE);
      return;
    }
    onConfirm(trimmedText);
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
          <Button onClick={submit} isLoading={isPending}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <LimitedTextarea
        label={label}
        value={text}
        maxLength={MUSE_REVIEW_MESSAGE_MAX_LENGTH}
        errorMessage={errorMessage}
        autoFocus
        onValueChange={(nextText) => {
          setText(nextText);
          setErrorMessage(null);
        }}
      />
    </Modal>
  );
};
