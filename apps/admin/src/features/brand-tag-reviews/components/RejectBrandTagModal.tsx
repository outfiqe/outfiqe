import { Button, FormBanner, Label, Modal, Select, Textarea } from "@outfiqe/design-system";
import { useId, useState } from "react";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";

import {
  type BrandTagReview,
  type RejectTagInput,
  TAG_REJECTION_REASON,
  type TagRejectionReason,
  tagRejectionReasonSchema,
} from "../api/brandTagReviewsSchemas";
import {
  REJECTION_NOTE_MAX_LENGTH,
  TAG_REJECTION_REASON_OPTIONS,
} from "../constants/brandTagReviews.constants";
import {
  buildRejectTagInput,
  isLiveTag,
  isRejectionNoteRequired,
} from "../utils/brandTagReviews.utils";

type RejectBrandTagModalProps = {
  tagReview: BrandTagReview;
  isPending: boolean;
  error: unknown;
  onSubmit: (input: RejectTagInput) => void;
  onClose: () => void;
};

export const RejectBrandTagModal = ({
  tagReview,
  isPending,
  error,
  onSubmit,
  onClose,
}: RejectBrandTagModalProps) => {
  const [reason, setReason] = useState<TagRejectionReason>(TAG_REJECTION_REASON.NOT_OUR_PRODUCT);
  const [note, setNote] = useState("");
  const reasonInputId = useId();
  const noteInputId = useId();
  const isRemovingLiveTag = isLiveTag(tagReview);
  const rejectTagInput = buildRejectTagInput(reason, note);
  const { creator, product } = tagReview;

  return (
    <Modal
      open
      onClose={onClose}
      title={isRemovingLiveTag ? "Remove this tag?" : "Decline this tag?"}
      description={
        isRemovingLiveTag
          ? `${creator.name}'s tag on ${product.name} stops showing on their look and won't earn commission on future sales.`
          : `${creator.name} is told why and can ask again a few times.`
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={rejectTagInput === null}
            isLoading={isPending}
            onClick={() => rejectTagInput && onSubmit(rejectTagInput)}
          >
            {isRemovingLiveTag ? "Remove tag" : "Decline tag"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {Boolean(error) && <FormBanner>{getBrandActionErrorMessage(error)}</FormBanner>}
        <div>
          <Label htmlFor={reasonInputId}>Reason</Label>
          <Select
            id={reasonInputId}
            value={reason}
            onChange={(event) => {
              const nextReason = tagRejectionReasonSchema.safeParse(event.target.value);
              if (nextReason.success) setReason(nextReason.data);
            }}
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
            {isRejectionNoteRequired(reason)
              ? "Note to the muse (required)"
              : "Note to the muse (optional)"}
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
