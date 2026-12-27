import { RecordFilterChips, RecordList, RecordToolbar } from "@outfiqe/components";
import { LOGISTICS_ALERT_LABELS, type LogisticsAlertType } from "@outfiqe/utils";
import { useState } from "react";

import { TextPromptModal } from "@/components/TextPromptModal";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import type { AlertListStatus, LogisticsAlert } from "../api/alertsSchemas";
import { useInfiniteLogisticsAlerts } from "../hooks/useInfiniteLogisticsAlerts";
import { useResolveLogisticsAlert } from "../hooks/useResolveLogisticsAlert";
import { LogisticsAlertRow } from "./LogisticsAlertRow";

const NO_ALERTS = 0;
const EVERY_ALERT_TYPE = "ALL";
const ALERT_NOUN = { singular: "alert", plural: "alerts" };
const MIN_NOTE_LENGTH = 3;

const STATUS_FILTER_OPTIONS: { value: AlertListStatus; label: string }[] = [
  { value: "OPEN", label: "Open" },
  { value: "RESOLVED", label: "Resolved" },
];

export const LogisticsAlertsPage = () => {
  const { canUse } = usePlatformPermissions();
  const canResolve = canUse(PLATFORM_MANAGE_PERMISSION.LOGISTICS);
  const [status, setStatus] = useState<AlertListStatus>("OPEN");
  const [alertType, setAlertType] = useState<LogisticsAlertType | null>(null);
  const [alertToResolve, setAlertToResolve] = useState<LogisticsAlert | null>(null);
  const alertsQuery = useInfiniteLogisticsAlerts(status, alertType);
  const resolveAlert = useResolveLogisticsAlert();
  const pages = alertsQuery.data?.pages ?? [];
  const alerts = pages.flatMap((page) => page.items);
  const openCounts = pages[0]?.openCounts ?? [];
  const alertTypeOptions: { value: LogisticsAlertType | typeof EVERY_ALERT_TYPE; label: string }[] =
    [
      { value: EVERY_ALERT_TYPE, label: "All" },
      ...openCounts.map(({ alertType: countedType, openCount }) => ({
        value: countedType,
        label: LOGISTICS_ALERT_LABELS[countedType],
        count: openCount,
      })),
    ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Delivery alerts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Bags and parcels that are running late or need someone to look at them. Most clear on
          their own once the bag or parcel moves on; resolve the rest with a note.
        </p>
      </div>

      <RecordToolbar>
        <RecordFilterChips
          label="Open or resolved alerts"
          options={STATUS_FILTER_OPTIONS}
          value={status}
          onChange={setStatus}
        />
        {openCounts.length > NO_ALERTS && (
          <RecordFilterChips
            label="Filter by alert"
            options={alertTypeOptions}
            value={alertType ?? EVERY_ALERT_TYPE}
            onChange={(chosenType) =>
              setAlertType(chosenType === EVERY_ALERT_TYPE ? null : chosenType)
            }
          />
        )}
      </RecordToolbar>

      <RecordList
        label="Delivery alerts"
        noun={ALERT_NOUN}
        records={alerts}
        isLoading={alertsQuery.isPending}
        errorMessage={alertsQuery.isError ? "We couldn't load delivery alerts." : null}
        onRetry={() => void alertsQuery.refetch()}
        emptyMessage={
          status === "OPEN" ? "Nothing needs attention right now." : "No resolved alerts yet."
        }
        hasMore={alertsQuery.hasNextPage}
        isLoadingMore={alertsQuery.isFetchingNextPage}
        onLoadMore={() => void alertsQuery.fetchNextPage()}
        renderRecord={(alert) => (
          <LogisticsAlertRow alert={alert} canResolve={canResolve} onResolve={setAlertToResolve} />
        )}
      />

      <TextPromptModal
        open={alertToResolve !== null}
        title="Resolve this alert"
        description="Say what you did, so the rest of the team knows."
        label="What you did"
        validate={(trimmedNote) =>
          trimmedNote.length < MIN_NOTE_LENGTH ? "Write a few words about what you did." : null
        }
        confirmLabel="Resolve"
        pendingLabel="Resolving…"
        isPending={resolveAlert.isPending}
        onConfirm={(note) => {
          if (!alertToResolve) return;
          resolveAlert.mutate(
            { alertId: alertToResolve.id, note },
            { onSuccess: () => setAlertToResolve(null) },
          );
        }}
        onCancel={() => setAlertToResolve(null)}
      />
    </div>
  );
};
