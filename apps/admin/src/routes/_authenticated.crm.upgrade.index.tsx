import { createFileRoute } from "@tanstack/react-router";

import { CrmUpgradePage } from "@/features/crm/upgrade/components/CrmUpgradePage";

export const Route = createFileRoute("/_authenticated/crm/upgrade/")({
  component: CrmUpgradePage,
});
