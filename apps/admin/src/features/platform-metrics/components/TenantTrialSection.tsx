import { Button, ConfirmModal, FormBanner } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { formatDate } from "@outfiqe/utils";
import { useState } from "react";

import { MetricRow, MetricSection } from "@/components/MetricParts";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { organizationsApi } from "@/features/organizations/api/organizationsApi";
import { GiveTrialModal } from "@/features/organizations/components/GiveTrialModal";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import type { TenantMetricDetail } from "../api/platformMetricsSchemas";
import { tenantDetailQueryKey } from "../constants/tenantMetrics.constants";
import { toTenantTrialState } from "../utils/tenantMetrics.utils";

const TRIAL_STATUS_LABEL = {
  eligible: "No trial yet",
  running: "Running",
  ended: "Ended",
} as const;

const EndTrialConfirm = ({
  tenant,
  onClose,
}: {
  tenant: TenantMetricDetail;
  onClose: () => void;
}) => {
  const { organizationId, name } = tenant;
  const endTrial = useApiMutation({
    mutationFn: () => organizationsApi.endTrial(organizationId),
    invalidateKeys: [tenantDetailQueryKey(organizationId)],
    successMessage: `Free trial ended for ${name}.`,
    onSuccess: () => onClose(),
  });

  return (
    <ConfirmModal
      open
      destructive
      title={`End the free trial of ${name}?`}
      description="The premium features lock straight away and the workspace goes back to the owner plus one staff member. Staff beyond that are paused, never deleted, and the owner is emailed who was paused."
      confirmLabel="End trial"
      pendingLabel="Ending…"
      isPending={endTrial.isPending}
      onConfirm={() => endTrial.mutate()}
      onCancel={onClose}
    >
      {endTrial.isError && <FormBanner>{getErrorMessage(endTrial.error)}</FormBanner>}
    </ConfirmModal>
  );
};

export const TenantTrialSection = ({ tenant }: { tenant: TenantMetricDetail }) => {
  const { canUse } = usePlatformPermissions();
  const [isGivingTrial, setIsGivingTrial] = useState(false);
  const [isEndingTrial, setIsEndingTrial] = useState(false);
  const trialState = toTenantTrialState(tenant);
  if (trialState === "unavailable") return null;

  const { organizationId, name, trialEndsAt, trialStaffSeats, trialGrantedAt, trialEndedEarlyAt } =
    tenant;
  const canManageTrial = canUse(PLATFORM_MANAGE_PERMISSION.ORGANIZATIONS);
  const endsOnLabel = trialState === "running" ? "Ends on" : "Ended on";

  return (
    <MetricSection
      title="Free trial"
      description="Outfiqe gives a trial of the premium CRM features to the brands it chooses. A workspace gets one trial."
    >
      <MetricRow label="Status" value={TRIAL_STATUS_LABEL[trialState]} />
      {trialEndsAt && <MetricRow label={endsOnLabel} value={formatDate(trialEndsAt)} />}
      {trialStaffSeats !== null && (
        <MetricRow label="Staff seats" value={trialStaffSeats.toLocaleString()} />
      )}
      {trialGrantedAt && <MetricRow label="Given on" value={formatDate(trialGrantedAt)} />}
      {trialEndedEarlyAt && (
        <MetricRow label="Ended early on" value={formatDate(trialEndedEarlyAt)} />
      )}

      {canManageTrial && trialState === "eligible" && (
        <div className="pt-3">
          <Button size="sm" onClick={() => setIsGivingTrial(true)}>
            Give free trial
          </Button>
        </div>
      )}
      {canManageTrial && trialState === "running" && (
        <div className="pt-3">
          <Button size="sm" variant="outline" onClick={() => setIsEndingTrial(true)}>
            End trial
          </Button>
        </div>
      )}

      {isGivingTrial && (
        <GiveTrialModal
          organizationId={organizationId}
          organizationName={name}
          invalidateKeys={[tenantDetailQueryKey(organizationId)]}
          onClose={() => setIsGivingTrial(false)}
        />
      )}
      {isEndingTrial && <EndTrialConfirm tenant={tenant} onClose={() => setIsEndingTrial(false)} />}
    </MetricSection>
  );
};
