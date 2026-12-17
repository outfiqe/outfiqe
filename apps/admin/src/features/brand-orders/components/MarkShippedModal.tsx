import { Button, Input, Label, Modal } from "@outfiqe/design-system";
import { useId, useState } from "react";

type MarkShippedModalProps = {
  isPending: boolean;
  onSubmit: (shippingDetails: { carrier: string; trackingNumber: string }) => void;
  onClose: () => void;
};

export const MarkShippedModal = ({ isPending, onSubmit, onClose }: MarkShippedModalProps) => {
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const carrierInputId = useId();
  const trackingInputId = useId();
  const trimmedCarrier = carrier.trim();
  const trimmedTrackingNumber = trackingNumber.trim();
  const canSubmit = trimmedCarrier.length > 0 && trimmedTrackingNumber.length > 0;

  return (
    <Modal
      open
      onClose={onClose}
      title="Mark as shipped"
      description="Add the carrier and tracking number so the buyer can follow the parcel."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!canSubmit}
            isLoading={isPending}
            onClick={() =>
              onSubmit({ carrier: trimmedCarrier, trackingNumber: trimmedTrackingNumber })
            }
          >
            Mark shipped
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor={carrierInputId}>Carrier</Label>
          <Input
            id={carrierInputId}
            value={carrier}
            onChange={(event) => setCarrier(event.target.value)}
            placeholder="e.g. Pathao, NCM"
          />
        </div>
        <div>
          <Label htmlFor={trackingInputId}>Tracking number</Label>
          <Input
            id={trackingInputId}
            value={trackingNumber}
            onChange={(event) => setTrackingNumber(event.target.value)}
          />
        </div>
      </div>
    </Modal>
  );
};
