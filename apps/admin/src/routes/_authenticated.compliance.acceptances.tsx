import { createFileRoute } from "@tanstack/react-router";

import { AcceptanceRecordsPage } from "@/features/compliance/acceptances/components/AcceptanceRecordsPage";

export const Route = createFileRoute("/_authenticated/compliance/acceptances")({
  component: AcceptanceRecordsPage,
});
