import { RecordRow, StatusBadge } from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";

import { getErrorMessage } from "@/lib/errorMessages";

import { pickupBoardApi } from "../api/pickupBoardApi";
import { RIDER_TASK_STATUS, type RiderTaskSummary } from "../api/pickupBoardSchemas";
import { PICKUP_BOARD_QUERY_KEY, RIDER_TASKS_QUERY_KEY } from "../constants/pickupBoardQueryKeys";
import { RIDER_TASK_STATUS_DESCRIPTION } from "../constants/riderTaskLabels";
import { formatRoundStart } from "../utils/roundTime.utils";

const NOTHING_COLLECTED = 0;

type RiderTaskRowProps = {
  task: RiderTaskSummary;
  canManage: boolean;
};

export const RiderTaskRow = ({ task, canManage }: RiderTaskRowProps) => {
  const { id, status, roundStartsAt, riderName, brandName, pickupLocationLabel } = task;
  const { stopCount, collectedCount, wastedReason } = task;
  const canCancel =
    canManage && status === RIDER_TASK_STATUS.ASSIGNED && collectedCount === NOTHING_COLLECTED;

  const cancelTask = useApiMutation({
    errorMessage: getErrorMessage,
    mutationFn: () => pickupBoardApi.cancelRiderTask(id),
    invalidateKeys: [PICKUP_BOARD_QUERY_KEY, RIDER_TASKS_QUERY_KEY],
    successMessage: "Visit cancelled. Its bags are back on the board.",
  });

  return (
    <RecordRow
      title={`${riderName} → ${brandName}`}
      details={`${pickupLocationLabel} · ${formatRoundStart(roundStartsAt)} · ${collectedCount} of ${stopCount} collected${wastedReason ? ` · ${wastedReason}` : ""}`}
      trailing={<StatusBadge {...RIDER_TASK_STATUS_DESCRIPTION[status]} />}
      actions={
        canCancel && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => cancelTask.mutate()}
            isLoading={cancelTask.isPending}
          >
            Cancel visit
          </Button>
        )
      }
    />
  );
};
