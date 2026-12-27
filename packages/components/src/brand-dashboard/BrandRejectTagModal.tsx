import { Button, FormBanner, Label, Modal, Select, Textarea } from "@outfiqe/design-system";
import { useId, useState } from "react";

import {
  DESTRUCTIVE_OUTLINE_CLASS_NAME,
  REJECTION_NOTE_MAX_LENGTH,
  TAG_REJECTION_REASON_OPTIONS,
} from "./brandDashboard.constants";
import type { BrandTagRejection, BrandTagReviewCardReview } from "./brandDashboard.types";
import { buildTagRejection } from "./brandDashboard.utils";

type BrandRejectTagModalProps = {
  tagReview: Pick<BrandTagReviewCardReview, "reviewStatus" | "creator" | "product">;
  isPending: boolean;
  errorMessage: string | null;
  onSubmit: (rejection: BrandTagRejection) => void;
  onClose: () => void;
};

export const BrandRejectTagModal = ({
  tagReview: { reviewStatus, creator, product },
  isPending,
  errorMessage,
  onSubmit,
  onClose,
}: BrandRejectTagModalProps) => {
  const [reason, setReason] = useState<BrandTagRejection["reason"]>("NOT_OUR_PRODUCT");
  const [note, setNote] = useState("");
  const reasonInputId = useId();
  const noteInputId = useId();
  const isRemovingLiveTag = reviewStatus === "APPROVED";
  const tagRejection = buildTagRejection(reason, note);

  const chooseReason = (chosenReason: string) => {
    const matchingOption = TAG_REJECTION_REASON_OPTIONS.find(({ value }) => value === chosenReason);
    if (matchingOption) setReason(matchingOption.value);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={isRemovingLiveTag ? "Remove this tag?" : "Decline this tag?"}
      description={
        isRemovingLiveTag
          ? `${creator.name}'s tag on ${product.name} stops showing on their look and won't earn commission on future sales.`
          : `${creator.name} is told why and can ask again up to 3 times.`
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="outline"
            disabled={tagRejection === null}
            isLoading={isPending}
            onClick={() => tagRejection && onSubmit(tagRejection)}
            className={DESTRUCTIVE_OUTLINE_CLASS_NAME}
          >
            {isRemovingLiveTag ? "Remove tag" : "Decline tag"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {errorMessage && <FormBanner>{errorMessage}</FormBanner>}
        <div>
          <Label htmlFor={reasonInputId}>Reason</Label>
          <Select
            id={reasonInputId}
            value={reason}
            onChange={(event) => chooseReason(event.target.value)}
          >
            {TAG_REJECTION_REASON_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor={noteInputId}>
            Note to {creator.name} {reason === "OTHER" ? "(required)" : "(optional)"}
          </Label>
          <Textarea
            id={noteInputId}
            value={note}
            rows={3}
            maxLength={REJECTION_NOTE_MAX_LENGTH}
            placeholder="What should they change before asking again?"
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      </div>
    </Modal>
  );
};
