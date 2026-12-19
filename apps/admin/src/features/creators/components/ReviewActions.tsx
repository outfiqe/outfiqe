import { Button, ConfirmModal } from "@outfiqe/design-system";
import { MUSE_REAPPLY_COOLDOWN_DAYS } from "@outfiqe/utils";
import { useState } from "react";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import {
  MUSE_REVIEW_ACTION,
  MUSE_REVIEW_ACTION_LABEL,
  type MuseReviewAction,
} from "../constants/museApplication.constants";
import { isReviewConflict, useMuseApplicationReview } from "../hooks/useMuseApplicationReview";
import { getAvailableReviewActions } from "../utils/museApplication.utils";
import { ReviewReasonModal } from "./ReviewReasonModal";

const DIRECT_ACTIONS: readonly MuseReviewAction[] = [MUSE_REVIEW_ACTION.START_REVIEW];
const OUTLINE_ACTIONS: readonly MuseReviewAction[] = [
  MUSE_REVIEW_ACTION.REJECT,
  MUSE_REVIEW_ACTION.REQUEST_INFO,
  MUSE_REVIEW_ACTION.REOPEN,
];

export const ReviewActions = ({ detail }: { detail: MuseApplicationDetail }) => {
  const { id, status, decidedAt, applicant } = detail;
  const [openAction, setOpenAction] = useState<MuseReviewAction | null>(null);
  const review = useMuseApplicationReview(id);
  const availableActions = getAvailableReviewActions({ status, decidedAt }, new Date());

  if (availableActions.length === 0) return null;

  const closeDialog = () => setOpenAction(null);

  const runAction = (action: MuseReviewAction, text?: string) =>
    review.mutate(
      { action, text },
      {
        onSuccess: closeDialog,
        onError: (error) => {
          if (isReviewConflict(error)) closeDialog();
        },
      },
    );

  const pickAction = (action: MuseReviewAction) => {
    if (DIRECT_ACTIONS.includes(action)) runAction(action);
    else setOpenAction(action);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {availableActions.map((action) => (
        <Button
          key={action}
          size="sm"
          variant={OUTLINE_ACTIONS.includes(action) ? "outline" : "default"}
          disabled={review.isPending}
          isLoading={review.isPending && review.variables.action === action && openAction === null}
          onClick={() => pickAction(action)}
        >
          {MUSE_REVIEW_ACTION_LABEL[action]}
        </Button>
      ))}

      <ConfirmModal
        open={openAction === MUSE_REVIEW_ACTION.APPROVE}
        title="Approve this application"
        description={`Approve ${applicant.name} as a muse? They'll get an email and can start posting.`}
        confirmLabel="Approve"
        isPending={review.isPending}
        onConfirm={() => runAction(MUSE_REVIEW_ACTION.APPROVE)}
        onCancel={closeDialog}
      />
      <ConfirmModal
        open={openAction === MUSE_REVIEW_ACTION.REOPEN}
        title="Reopen this application"
        description="This undoes a rejection made by mistake. The application goes back to the review queue and the applicant is no longer blocked from a new application."
        confirmLabel="Reopen"
        isPending={review.isPending}
        onConfirm={() => runAction(MUSE_REVIEW_ACTION.REOPEN)}
        onCancel={closeDialog}
      />
      {openAction === MUSE_REVIEW_ACTION.REJECT && (
        <ReviewReasonModal
          title="Reject this application"
          description={`The applicant sees this reason. They can apply again after ${MUSE_REAPPLY_COOLDOWN_DAYS} days.`}
          label="Reason"
          confirmLabel="Reject application"
          isPending={review.isPending}
          onConfirm={(reason) => runAction(MUSE_REVIEW_ACTION.REJECT, reason)}
          onCancel={closeDialog}
        />
      )}
      {openAction === MUSE_REVIEW_ACTION.REQUEST_INFO && (
        <ReviewReasonModal
          title="Request more information"
          description="The applicant sees this message and can update their application."
          label="Message"
          confirmLabel="Send request"
          isPending={review.isPending}
          onConfirm={(message) => runAction(MUSE_REVIEW_ACTION.REQUEST_INFO, message)}
          onCancel={closeDialog}
        />
      )}
    </div>
  );
};
