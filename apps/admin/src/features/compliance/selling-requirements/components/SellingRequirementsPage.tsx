import { ConfirmModal, FormBanner, Skeleton, StatCard, Switch } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { CompliancePageHeader } from "../../components/CompliancePageHeader";
import { LoadError } from "../../components/LoadError";
import { COMPLIANCE_QUERY_ROOT } from "../../constants/compliance.constants";
import { type SellingReadiness, sellingRequirementsApi } from "../api/sellingRequirementsApi";

const READINESS_KEY = [COMPLIANCE_QUERY_ROOT, "selling-readiness"] as const;

const countBrands = (count: number) => `${count} ${count === 1 ? "brand" : "brands"}`;

const describeSwitch = ({
  isEnforced,
  activeBrandsNotMeetingRequirementsCount,
  heldActiveBrandCount,
}: SellingReadiness) =>
  isEnforced
    ? `${countBrands(heldActiveBrandCount)} currently on hold will be able to sell again.`
    : `${countBrands(activeBrandsNotMeetingRequirementsCount)} will be held. Their products leave the storefront and can't be bought until they meet the requirements.`;

const SellingSwitch = ({ readiness }: { readiness: SellingReadiness }) => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.COMPLIANCE);
  const queryClient = useQueryClient();
  const switchId = useId();
  const [isConfirming, setIsConfirming] = useState(false);
  const {
    isEnforced,
    isSellerAgreementPublished,
    activeBrandCount,
    activeBrandsNotMeetingRequirementsCount,
    heldActiveBrandCount,
  } = readiness;

  const change = useApiMutation({
    successMessage: "Selling requirements updated.",
    mutationFn: sellingRequirementsApi.setEnforced,
    onSuccess: (updatedReadiness) => {
      queryClient.setQueryData(READINESS_KEY, updatedReadiness);
      setIsConfirming(false);
    },
  });

  const askForConfirmation = () => {
    change.reset();
    void queryClient.invalidateQueries({ queryKey: READINESS_KEY });
    setIsConfirming(true);
  };

  const isTurningOnBlocked = !isEnforced && !isSellerAgreementPublished;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Active brands" value={activeBrandCount} />
        <StatCard
          label="Not meeting the requirements"
          value={activeBrandsNotMeetingRequirementsCount}
        />
        <StatCard label="On hold now" value={heldActiveBrandCount} />
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
        <Switch
          id={switchId}
          checked={isEnforced}
          disabled={!canManage || isTurningOnBlocked}
          onChange={askForConfirmation}
        />
        <label htmlFor={switchId} className="text-sm font-medium text-foreground">
          Require verification and the seller agreement to sell
        </label>
      </div>

      {isTurningOnBlocked && (
        <p className="text-sm text-muted-foreground">
          Publish a seller agreement before turning this on.
        </p>
      )}

      {isConfirming && (
        <ConfirmModal
          open
          title={isEnforced ? "Turn selling requirements off?" : "Turn selling requirements on?"}
          description={describeSwitch(readiness)}
          confirmLabel={isEnforced ? "Turn off" : "Turn on"}
          isPending={change.isPending}
          onConfirm={() => change.mutate(!isEnforced)}
          onCancel={() => setIsConfirming(false)}
        >
          {change.isError && <FormBanner>{getErrorMessage(change.error)}</FormBanner>}
        </ConfirmModal>
      )}
    </div>
  );
};

export const SellingRequirementsPage = () => {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: READINESS_KEY,
    queryFn: sellingRequirementsApi.getReadiness,
  });

  return (
    <div className="space-y-5">
      <CompliancePageHeader title="Selling requirements">
        When this is on, a brand sells only once its business details are verified and it has
        accepted the seller agreement.
      </CompliancePageHeader>

      {isLoading && <Skeleton className="h-40 w-full" />}
      {isError && !data && (
        <LoadError
          message="Couldn't load the selling requirements."
          onRetry={() => void refetch()}
        />
      )}
      {data && <SellingSwitch readiness={data} />}
    </div>
  );
};
