import {
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Button, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";

import { getErrorMessage } from "@/lib/errorMessages";
import { useRecordSearch } from "@/lib/useRecordSearch";
import { oneOfFilter, rawTextFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { PlanGateBanner } from "../../billing/components/PlanGateBanner";
import { CrmMemberFilter } from "../../components/CrmMemberFilter";
import { CrmPageHeader } from "../../components/CrmPageHeader";
import { CRM_PAGE_TEXT } from "../../constants/crmPageContent";
import { useCrmPermissions } from "../../hooks/useCrmPermissions";
import { useNewRecordModal } from "../../hooks/useNewRecordModal";
import { formatDate } from "../../utils/format.utils";
import { crmActivitiesApi } from "../api/activitiesApi";
import type { Task } from "../api/activitiesSchemas";
import { TASKS_QUERY_KEY } from "../constants/tasksQueryKeys";
import { useTaskAssignees } from "../hooks/useTaskAssignees";
import { useTaskCounts } from "../hooks/useTaskCounts";
import { TASK_DUE_FILTERS, type TaskDueFilter, toTaskDueRange } from "../utils/taskDue.utils";
import { NewTaskModal } from "./NewTaskModal";

const TASKS_WRITE_PERMISSION = "tasks:write";
const OPEN_TASK_STATUS = "OPEN";
const ALL_TASKS = "";
const DUE_FILTER = oneOfFilter<TaskDueFilter | typeof ALL_TASKS>(TASK_DUE_FILTERS, ALL_TASKS);

const DUE_CHIPS: { value: TaskDueFilter | typeof ALL_TASKS; label: string; empty: string }[] = [
  { value: ALL_TASKS, label: "All", empty: "No tasks yet. Add one so nothing gets forgotten." },
  { value: "overdue", label: "Overdue", empty: "Nothing is overdue. Nice work." },
  { value: "today", label: "Today", empty: "Nothing is due today." },
  { value: "upcoming", label: "Upcoming", empty: "Nothing is coming up yet." },
];

const TASK_NOUN = { singular: "task", plural: "tasks" };

const isOverdue = (task: Task) => task.status === "OPEN" && new Date(task.dueAt) < new Date();

export const TasksPage = () => {
  const { organization, hasPermission } = useCrmPermissions();
  const { assignees, newTaskBlockedReason } = useTaskAssignees();
  const [dueFilter, setDueFilter] = useSearchFilter("due", DUE_FILTER);
  const [assigneeFilter, setAssigneeFilter] = useSearchFilter("assignee", rawTextFilter);
  const { searchText, setSearchText, searchTerm } = useRecordSearch();
  const taskScope = {
    q: searchTerm || undefined,
    assigneeMembershipId: assigneeFilter || undefined,
  };
  const { data: dueCounts } = useTaskCounts(taskScope);

  const {
    data: tasks,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: [...TASKS_QUERY_KEY, "list", dueFilter, taskScope],
    queryFn: () =>
      crmActivitiesApi.listTasks({
        ...taskScope,
        ...(dueFilter ? { status: OPEN_TASK_STATUS, ...toTaskDueRange(dueFilter) } : {}),
      }),
  });

  const { isNewRecordModalOpen, openNewRecordModal, closeNewRecordModal } = useNewRecordModal();

  const toggleTask = useApiMutation({
    mutationFn: (task: Task) =>
      crmActivitiesApi.updateTask(task.id, { status: task.status === "OPEN" ? "DONE" : "OPEN" }),
    invalidateKeys: [TASKS_QUERY_KEY],
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const describeNoTasks = () => {
    if (searchTerm) return `No tasks match "${searchTerm}".`;
    if (assigneeFilter) return "No tasks for this person here.";
    return DUE_CHIPS.find(({ value }) => value === dueFilter)?.empty;
  };

  return (
    <div>
      {organization && (
        <PlanGateBanner advancedFeaturesEnabled={organization.advancedFeaturesEnabled} />
      )}

      <CrmPageHeader
        {...CRM_PAGE_TEXT.tasks}
        actions={
          (newTaskBlockedReason || (assignees && assignees.length > 0)) && (
            <Button size="sm" disabledReason={newTaskBlockedReason} onClick={openNewRecordModal}>
              New task
            </Button>
          )
        }
      />

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search tasks",
          placeholder: "Search by task or teammate",
        }}
      >
        <RecordFilterChips
          label="Filter by due date"
          options={DUE_CHIPS.map(({ value, label }) => ({
            value,
            label,
            count: dueCounts?.[value || "all"],
          }))}
          value={dueFilter}
          onChange={setDueFilter}
        />
        <CrmMemberFilter
          label="Filter by assignee"
          allLabel="Everyone"
          value={assigneeFilter}
          onChange={setAssigneeFilter}
        />
      </RecordToolbar>

      <RecordList
        label="Tasks"
        noun={TASK_NOUN}
        records={tasks ?? []}
        isLoading={isLoading}
        errorMessage={error ? getErrorMessage(error) : null}
        onRetry={() => void refetch()}
        emptyMessage={describeNoTasks()}
        renderRecord={(task) => (
          <RecordRow
            media={
              <input
                type="checkbox"
                aria-label={`Mark ${task.title} ${task.status === "OPEN" ? "done" : "open"}`}
                checked={task.status === "DONE"}
                disabled={!hasPermission(TASKS_WRITE_PERMISSION)}
                onChange={() => toggleTask.mutate(task)}
                className="cursor-pointer disabled:cursor-not-allowed"
              />
            }
            title={
              <span className={task.status === "DONE" ? "text-muted-foreground line-through" : ""}>
                {task.title}
              </span>
            }
            details={`${task.assigneeName ?? "Unassigned"} · due ${formatDate(task.dueAt)}`}
            trailing={isOverdue(task) && <StatusBadge label="Overdue" tone="negative" />}
          />
        )}
      />

      {!newTaskBlockedReason && isNewRecordModalOpen && assignees && (
        <NewTaskModal open onClose={closeNewRecordModal} assignees={assignees} />
      )}
    </div>
  );
};
