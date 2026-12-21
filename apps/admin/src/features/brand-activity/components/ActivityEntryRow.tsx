import { Badge } from "@outfiqe/design-system";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { formatDateTime } from "@/features/crm/utils/format.utils";

import { ACTIVITY_OUTCOME, type BrandActivityEntry } from "../api/brandActivitySchemas";
import {
  describeRefusedAttempt,
  formatChangeValue,
  toActivityActionLabel,
  toChangeFieldLabel,
} from "../utils/brandActivity.utils";

export const ActivityEntryRow = ({ entry }: { entry: BrandActivityEntry }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const detailsId = useId();
  const { action, outcome, attemptedPermission, actorName, actorBrandRole, createdAt, changes } =
    entry;
  const changedFields = Object.entries(changes);
  const wasRefused = outcome === ACTIVITY_OUTCOME.DENIED;

  return (
    <li className="rounded-xl border border-border bg-card">
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls={detailsId}
        onClick={() => setIsExpanded((wasExpanded) => !wasExpanded)}
        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="min-w-0 break-words">
          <span className="block text-sm font-medium text-foreground">
            {actorName}{" "}
            <span className="font-normal text-muted-foreground">
              ({actorBrandRole === "OWNER" ? "owner" : "staff"})
            </span>{" "}
            {wasRefused
              ? describeRefusedAttempt(attemptedPermission)
              : toActivityActionLabel(action).toLowerCase()}
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {formatDateTime(createdAt)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {wasRefused && (
            <Badge tone="negative" showDot={false}>
              Refused
            </Badge>
          )}
          <ChevronDown
            aria-hidden
            className={`size-4 text-muted-foreground transition-transform ${isExpanded ? "rotate-180" : ""}`}
          />
        </span>
      </button>

      {isExpanded && (
        <div id={detailsId} className="border-t border-border px-4 py-3 text-sm">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {toActivityActionLabel(action)}
          </p>
          {changedFields.length === 0 ? (
            <p className="mt-2 text-muted-foreground">No field changes were recorded.</p>
          ) : (
            <dl className="mt-2 space-y-1.5">
              {changedFields.map(([fieldName, { from, to }]) => (
                <div key={fieldName} className="flex flex-wrap gap-x-2">
                  <dt className="font-medium text-foreground">{toChangeFieldLabel(fieldName)}</dt>
                  <dd className="min-w-0 break-words text-muted-foreground">
                    {formatChangeValue(from)} → {formatChangeValue(to)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </li>
  );
};
