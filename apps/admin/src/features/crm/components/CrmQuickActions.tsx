import { Button } from "@outfiqe/design-system";
import { Link } from "@tanstack/react-router";

import { MetricSection } from "@/components/MetricParts";

import { useCrmPermissions } from "../hooks/useCrmPermissions";
import { useNewTaskBlockedReason } from "../hooks/useNewTaskBlockedReason";

const NEW_TASK_LABEL = "New task";

const QUICK_ACTIONS = [
  {
    label: "New contact",
    to: "/crm/contacts",
    readPermission: "contacts:read",
    writePermission: "contacts:write",
  },
  {
    label: "New opportunity",
    to: "/crm/pipeline",
    readPermission: "pipeline:read",
    writePermission: "deals:write",
  },
  {
    label: "New ticket",
    to: "/crm/support",
    readPermission: "tickets:read",
    writePermission: "tickets:write",
  },
  {
    label: NEW_TASK_LABEL,
    to: "/crm/tasks",
    readPermission: "tasks:read",
    writePermission: "tasks:write",
  },
] as const;

const OPEN_NEW_RECORD_MODAL = { new: "yes" };

export const CrmQuickActions = () => {
  const { hasPermission, getBlockedReason } = useCrmPermissions();
  const newTaskBlockedReason = useNewTaskBlockedReason();
  const visibleActions = QUICK_ACTIONS.filter(({ readPermission }) =>
    hasPermission(readPermission),
  ).map(({ label, to, writePermission }) => ({
    label,
    to,
    blockedReason:
      label === NEW_TASK_LABEL ? newTaskBlockedReason : getBlockedReason(writePermission),
  }));
  if (visibleActions.length === 0) return null;

  return (
    <MetricSection title="Quick actions" description="Add something new in one step.">
      <div className="flex flex-wrap gap-2">
        {visibleActions.map(({ label, to, blockedReason }) =>
          blockedReason ? (
            <Button key={label} size="sm" variant="outline" disabledReason={blockedReason}>
              {label}
            </Button>
          ) : (
            <Button key={label} asChild size="sm" variant="outline">
              <Link to={to} search={OPEN_NEW_RECORD_MODAL}>
                {label}
              </Link>
            </Button>
          ),
        )}
      </div>
    </MetricSection>
  );
};
