import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { useState } from "react";

import { getErrorMessage } from "@/lib/errorMessages";

import { crmBillingApi } from "../../billing/api/billingApi";
import { PlanCheckoutModal } from "../../billing/components/PlanCheckoutModal";
import { PlanComparison } from "../../billing/components/PlanComparison";
import { BILLING_MANAGE_PERMISSION } from "../../billing/constants/billingPermissions";
import { BILLING_OVERVIEW_KEY } from "../../billing/constants/billingQueryKeys";
import { CrmPageHeader } from "../../components/CrmPageHeader";
import { BillingSkeleton } from "../../components/CrmSkeletons";
import { useCrmOrganizationQuery } from "../../hooks/useCrmOrganizationQuery";
import { useCrmPermissions } from "../../hooks/useCrmPermissions";
import { readCrmFeature } from "../utils/crmFeature.utils";
import { hasHadCrmBefore, toUpgradePageText } from "../utils/upgradePageText.utils";
import { CrmBenefitList } from "./CrmBenefitList";

const MINIMUM_SEATS = 1;

export const CrmUpgradePage = () => {
  const {
    data: overview,
    isLoading,
    error,
  } = useQuery({ queryKey: BILLING_OVERVIEW_KEY, queryFn: crmBillingApi.getOverview });
  const { data: organization, isPending: isOrganizationPending } = useCrmOrganizationQuery();
  const { getBlockedReason } = useCrmPermissions();
  const blockedReason = getBlockedReason(BILLING_MANAGE_PERMISSION);
  const search = useSearch({ strict: false });
  const featuredFeature = readCrmFeature("feature" in search ? search.feature : undefined);
  const isChoosingWording = isLoading || isOrganizationPending;
  const isRenewal = hasHadCrmBefore({
    subscriptionStatus: overview?.subscription?.status,
    trialEndsAt: organization?.trialEndsAt,
  });
  const [chosenPlanId, setChosenPlanId] = useState<string | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  const openCheckout = (planId?: string) => {
    setChosenPlanId(planId ?? null);
    setIsCheckoutOpen(true);
  };

  return (
    <div>
      {isChoosingWording ? (
        <div className="space-y-2" aria-hidden="true">
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
      ) : (
        <CrmPageHeader {...toUpgradePageText(featuredFeature, isRenewal)} />
      )}

      <CrmBenefitList featuredFeature={featuredFeature} />

      <div className="mt-6 space-y-6">
        {isLoading && <BillingSkeleton />}
        {!isLoading && (error || !overview) && <FormBanner>{getErrorMessage(error)}</FormBanner>}

        {overview && overview.planCatalog.length === 0 && (
          <FormBanner tone="neutral">
            No plans are available right now. Please check back soon.
          </FormBanner>
        )}

        {overview && overview.planCatalog.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Button disabledReason={blockedReason} onClick={() => openCheckout()}>
                See plans and subscribe
              </Button>
              <Link to="/crm/billing" className="text-sm font-medium text-foreground underline">
                View billing and invoices
              </Link>
            </div>

            <PlanComparison
              plans={overview.planCatalog}
              currentPlanId={null}
              blockedReason={blockedReason}
              onChoosePlan={openCheckout}
            />

            {isCheckoutOpen && (
              <PlanCheckoutModal
                open={isCheckoutOpen}
                onClose={() => setIsCheckoutOpen(false)}
                planCatalog={overview.planCatalog}
                activeSeatCount={overview.activeSeatCount}
                initialPlanId={chosenPlanId ?? overview.planCatalog[0]?.id ?? ""}
                initialSeats={Math.max(overview.activeSeatCount, MINIMUM_SEATS)}
                payExistingInvoiceId={null}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};
