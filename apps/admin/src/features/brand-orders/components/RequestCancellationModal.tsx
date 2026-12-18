import { Button, Label, Modal, Textarea } from "@outfiqe/design-system";
import { useId, useState } from "react";

import {
  CANCELLATION_REASON_MAX_LENGTH,
  CANCELLATION_REASON_MIN_LENGTH,
} from "../constants/brandOrders.constants";

type RequestCancellationModalProps = {
  isPending: boolean;
  onSubmit: (reason: string) => void;
  onClose: () => void;
};

export const RequestCancellationModal = ({
  isPending,
  onSubmit,
  onClose,
}: RequestCancellationModalProps) => {
  const [reason, setReason] = useState("");
  const reasonInputId = useId();
  const trimmedReason = reason.trim();
  const canSubmit = trimmedReason.length >= CANCELLATION_REASON_MIN_LENGTH;

  return (
    <Modal
      open
      onClose={onClose}
      title="Request cancellation"
      description="Tell us why this shipment can't be fulfilled. A team member reviews the request and processes any refund."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Back
          </Button>
          <Button
            disabled={!canSubmit}
            isLoading={isPending}
            onClick={() => onSubmit(trimmedReason)}
          >
            Send request
          </Button>
        </div>
      }
    >
      <Label htmlFor={reasonInputId}>Reason</Label>
      <Textarea
        id={reasonInputId}
        value={reason}
        rows={4}
        maxLength={CANCELLATION_REASON_MAX_LENGTH}
        placeholder="e.g. This item sold out in-store before we could pack it."
        onChange={(event) => setReason(event.target.value)}
      />
    </Modal>
  );
};
