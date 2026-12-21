import { Button, FormBanner } from "@outfiqe/design-system";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { getErrorMessage } from "@/lib/errorMessages";

import { crmBillingApi } from "../../billing/api/billingApi";
import { PlanCheckoutModal } from "../../billing/components/PlanCheckoutModal";
import { PlanComparison } from "../../billing/components/PlanComparison";
import { BILLING_OVERVIEW_KEY } from "../../billing/constants/billingQueryKeys";
import { CrmPageHeader } from "../../components/CrmPageHeader";
import { BillingSkeleton } from "../../components/CrmSkeletons";
import { CRM_PAGE_TEXT } from "../../constants/crmPageContent";
import { CRM_BENEFITS } from "../constants/crmBenefits";

const MINIMUM_SEATS = 1;

export const CrmUpgradePage = () => {
  const {
    data: overview,
    isLoading,
    error,
  } = useQuery({ queryKey: BILLING_OVERVIEW_KEY, queryFn: crmBillingApi.getOverview });
  const [chosenPlanId, setChosenPlanId] = useState<string | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  const openCheckout = (planId?: string) => {
    setChosenPlanId(planId ?? null);
    setIsCheckoutOpen(true);
  };

  return (
    <div>
      <CrmPageHeader {...CRM_PAGE_TEXT.upgrade} />

      <ul className="mt-6 grid gap-3 sm:grid-cols-2" aria-label="What the CRM includes">
        {CRM_BENEFITS.map(({ title, description }) => (
          <li key={title} className="rounded-xl border border-border bg-card p-4">
            <h2 className="font-semibold text-foreground">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          </li>
        ))}
      </ul>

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
              <Button onClick={() => openCheckout()}>See plans and subscribe</Button>
              <Link to="/crm/billing" className="text-sm font-medium text-foreground underline">
                View billing and invoices
              </Link>
            </div>

            <PlanComparison
              plans={overview.planCatalog}
              currentPlanId={null}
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
