import type { StatusDescription } from "@outfiqe/components";

import {
  type BoardReturn,
  RIDER_TASK_STATUS,
  type RiderTaskStatus,
} from "../api/pickupBoardSchemas";

export const BOARD_RETURN_SOURCE_LABELS: Record<BoardReturn["source"], string> = {
  PARCEL_RETURNED: "parcel came back",
  FAILED_INSPECTION: "failed our quality check",
};

export const RIDER_TASK_STATUS_DESCRIPTION: Record<RiderTaskStatus, StatusDescription> = {
  [RIDER_TASK_STATUS.ASSIGNED]: { label: "Assigned", tone: "neutral" },
  [RIDER_TASK_STATUS.IN_PROGRESS]: { label: "Collecting", tone: "positive" },
  [RIDER_TASK_STATUS.COMPLETED]: { label: "Done", tone: "success" },
  [RIDER_TASK_STATUS.WASTED]: { label: "Wasted visit", tone: "negative" },
  [RIDER_TASK_STATUS.CANCELLED]: { label: "Cancelled", tone: "neutral" },
};
