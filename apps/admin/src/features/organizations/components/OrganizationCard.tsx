import { RecordRow, StatusBadge } from "@outfiqe/components";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { VIEW_METRICS_PERMISSION } from "@/features/platform-metrics/constants/tenantMetrics.constants";
import {
  toLastUsedLabel,
  toPlanLabel,
  toSubscriptionLabel,
} from "@/features/platform-metrics/utils/tenantMetrics.utils";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import type { OrganizationListItem } from "../api/organizationsSchemas";
import { OwnerHandoffRow } from "./OwnerHandoffRow";

const SINGLE_MEMBER = 1;

const toMemberLabel = (memberCount: number) =>
  `${memberCount.toLocaleString()} ${memberCount === SINGLE_MEMBER ? "member" : "members"}`;

export const OrganizationCard = ({ organization }: { organization: OrganizationListItem }) => {
  const { canUse } = usePlatformPermissions();
  const { id, name, subdomain, plan, subscriptionStatus, linkedBrandName, ownerName } =
    organization;
  const { memberCount, lastCrmActivityAt, ownerHandoff } = organization;
  const statusLabel = toSubscriptionLabel(subscriptionStatus);
  const canOpenMetrics = canUse(VIEW_METRICS_PERMISSION);

  return (
    <RecordRow
      href={canOpenMetrics ? `/platform/metrics/${id}` : undefined}
      LinkComponent={brandPlatformComponents.LinkComponent}
      title={name}
      details={
        <>
          <span className="block">
            {`${subdomain} · ${linkedBrandName ? `Brand: ${linkedBrandName}` : "No linked brand"} · ${ownerName ? `Owner: ${ownerName}` : "Owner hasn't accepted yet"}`}
          </span>
          <span className="block">
            {`${toMemberLabel(memberCount)} · Last used: ${toLastUsedLabel(lastCrmActivityAt)}`}
          </span>
        </>
      }
      trailing={
        <>
          <StatusBadge label={toPlanLabel(plan)} tone="neutral" />
          {statusLabel && <StatusBadge label={statusLabel} tone="neutral" />}
        </>
      }
      footer={
        ownerHandoff && (
          <OwnerHandoffRow
            organization={organization}
            ownerHandoff={ownerHandoff}
            canSend={canUse(PLATFORM_MANAGE_PERMISSION.ORGANIZATIONS)}
          />
        )
      }
    />
  );
};
