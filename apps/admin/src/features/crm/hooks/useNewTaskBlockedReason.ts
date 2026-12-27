import { TEAM_LIST_NEEDED_REASON } from "../constants/blockedReasons";
import { useCrmPermissions } from "./useCrmPermissions";

export const useNewTaskBlockedReason = (): string | undefined => {
  const { hasPermission, getBlockedReason } = useCrmPermissions();
  const canChooseAssignee = hasPermission("members:read");

  return (
    getBlockedReason("tasks:write") ?? (canChooseAssignee ? undefined : TEAM_LIST_NEEDED_REASON)
  );
};
