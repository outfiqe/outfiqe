import { useQuery } from "@tanstack/react-query";

import { crmActivitiesApi } from "../api/activitiesApi";
import { TASKS_QUERY_KEY } from "../constants/tasksQueryKeys";
import { toTodayBounds } from "../utils/taskDue.utils";

export const useTaskCounts = (scope: { q?: string; assigneeMembershipId?: string }) =>
  useQuery({
    queryKey: [...TASKS_QUERY_KEY, "counts", scope],
    queryFn: () => crmActivitiesApi.countTasks({ ...scope, ...toTodayBounds() }),
  });
