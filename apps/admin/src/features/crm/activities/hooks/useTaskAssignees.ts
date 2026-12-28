import { useQuery } from "@tanstack/react-query";

import { useCrmPermissions } from "../../hooks/useCrmPermissions";
import { crmActivitiesApi } from "../api/activitiesApi";
import { TASK_ASSIGNEES_QUERY_KEY } from "../constants/tasksQueryKeys";

const TASKS_WRITE_PERMISSION = "tasks:write";

export const useTaskAssignees = () => {
  const { hasPermission, getBlockedReason } = useCrmPermissions();
  const { data: assignees } = useQuery({
    queryKey: TASK_ASSIGNEES_QUERY_KEY,
    queryFn: crmActivitiesApi.listTaskAssignees,
    enabled: hasPermission(TASKS_WRITE_PERMISSION),
  });

  return { assignees, newTaskBlockedReason: getBlockedReason(TASKS_WRITE_PERMISSION) };
};
