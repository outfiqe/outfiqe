import { RecordRow } from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { LOGISTICS_ALERT_LABELS } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";

import type { LogisticsAlert } from "../api/alertsSchemas";
import { formatAlertTime } from "../utils/alert.utils";

type LogisticsAlertRowProps = {
  alert: LogisticsAlert;
  canResolve: boolean;
  onResolve: (alert: LogisticsAlert) => void;
};

const AlertSubjectLink = ({ alert }: { alert: LogisticsAlert }) => {
  if (alert.shipmentId) {
    return (
      <Link
        to="/logistics/parcels/$shipmentId"
        params={{ shipmentId: alert.shipmentId }}
        className="font-mono text-sm text-foreground underline-offset-2 hover:underline"
      >
        {alert.trackingCode ?? "Open parcel"}
      </Link>
    );
  }
  if (alert.orderId) {
    return (
      <Link
        to="/orders/$orderId"
        params={{ orderId: alert.orderId }}
        className="text-sm text-foreground underline-offset-2 hover:underline"
      >
        Open order
      </Link>
    );
  }
  return null;
};

export const LogisticsAlertRow = ({ alert, canResolve, onResolve }: LogisticsAlertRowProps) => {
  const place = [alert.brandName, alert.hubName].filter(Boolean).join(" · ");
  return (
    <RecordRow
      title={LOGISTICS_ALERT_LABELS[alert.alertType]}
      details={
        <>
          <span className="block">
            {place ? `${place} · ` : ""}raised {formatAlertTime(alert.raisedAt)}
          </span>
          {alert.detail && <span className="block">{alert.detail}</span>}
          <span className="block">
            <AlertSubjectLink alert={alert} />
          </span>
        </>
      }
      actions={
        canResolve &&
        !alert.resolvedAt && (
          <Button size="sm" variant="outline" onClick={() => onResolve(alert)}>
            Resolve
          </Button>
        )
      }
      footer={
        alert.resolvedAt && (
          <p className="text-muted-foreground">
            {alert.isAutoResolved
              ? `Cleared on its own ${formatAlertTime(alert.resolvedAt)}`
              : `Resolved by ${alert.resolvedByName ?? "a removed account"}: ${alert.resolutionNote ?? ""}`}
          </p>
        )
      }
    />
  );
};
