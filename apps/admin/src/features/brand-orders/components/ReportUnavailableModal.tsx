import { Button, Label, Modal, Select, Textarea } from "@outfiqe/design-system";
import { useId, useState } from "react";

import type { BrandShipmentItem, ReportUnavailableItemsInput } from "../api/brandOrdersSchemas";
import {
  UNAVAILABLE_REASON_MAX_LENGTH,
  UNAVAILABLE_REASON_MIN_LENGTH,
} from "../constants/brandOrders.constants";
import { unitsStillToSend } from "../utils/shipmentStatus.utils";

const NOTHING_MISSING = 0;
const NONE_OPTION_COUNT = 1;

type ReportUnavailableModalProps = {
  items: BrandShipmentItem[];
  isPending: boolean;
  onSubmit: (report: ReportUnavailableItemsInput) => void;
  onClose: () => void;
};

export const ReportUnavailableModal = ({
  items,
  isPending,
  onSubmit,
  onClose,
}: ReportUnavailableModalProps) => {
  const [missingUnitsByItemId, setMissingUnitsByItemId] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const reasonInputId = useId();
  const reportableItems = items.filter((item) => unitsStillToSend(item) > NOTHING_MISSING);
  const lines = Object.entries(missingUnitsByItemId)
    .filter(([, qty]) => qty > NOTHING_MISSING)
    .map(([orderItemId, qty]) => ({ orderItemId, qty }));
  const trimmedReason = reason.trim();
  const canSubmit =
    lines.length > NOTHING_MISSING && trimmedReason.length >= UNAVAILABLE_REASON_MIN_LENGTH;

  return (
    <Modal
      open
      onClose={onClose}
      title="Can't supply an item"
      description="Tell us which items you can't send. Outfiqe reviews it and refunds the buyer for those items. Pack and send everything else as usual."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Back
          </Button>
          <Button
            disabled={!canSubmit}
            isLoading={isPending}
            onClick={() => onSubmit({ lines, reason: trimmedReason })}
          >
            Send to Outfiqe
          </Button>
        </div>
      }
    >
      <ul className="space-y-3">
        {reportableItems.map((item) => {
          const selectId = `unavailable-qty-${item.id}`;
          return (
            <li key={item.id} className="flex items-center justify-between gap-3 text-sm">
              <label htmlFor={selectId} className="min-w-0 break-words text-foreground">
                {item.productName} · {item.sizeLabel}
              </label>
              <Select
                id={selectId}
                className="w-32 shrink-0"
                value={missingUnitsByItemId[item.id] ?? NOTHING_MISSING}
                onChange={(event) =>
                  setMissingUnitsByItemId((current) => ({
                    ...current,
                    [item.id]: Number(event.target.value),
                  }))
                }
              >
                {Array.from(
                  { length: unitsStillToSend(item) + NONE_OPTION_COUNT },
                  (_unused, units) => (
                    <option key={units} value={units}>
                      {units === NOTHING_MISSING ? "Can supply" : `${units} missing`}
                    </option>
                  ),
                )}
              </Select>
            </li>
          );
        })}
      </ul>
      <div className="mt-4">
        <Label htmlFor={reasonInputId}>What happened?</Label>
        <Textarea
          id={reasonInputId}
          value={reason}
          maxLength={UNAVAILABLE_REASON_MAX_LENGTH}
          placeholder="e.g. The last one in this size was damaged."
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
    </Modal>
  );
};
