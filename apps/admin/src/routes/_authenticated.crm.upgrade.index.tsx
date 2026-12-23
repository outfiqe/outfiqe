import { createFileRoute } from "@tanstack/react-router";

import { CrmUpgradePage } from "@/features/crm/upgrade/components/CrmUpgradePage";
import type { CrmFeature } from "@/features/crm/upgrade/constants/crmBenefits";
import { readCrmFeature } from "@/features/crm/upgrade/utils/crmFeature.utils";

export const Route = createFileRoute("/_authenticated/crm/upgrade/")({
  validateSearch: (search: Record<string, unknown>): { feature?: CrmFeature } => ({
    feature: readCrmFeature(search.feature),
  }),
  component: CrmUpgradePage,
});
