import { createFileRoute } from "@tanstack/react-router";

import { VerificationQueuePage } from "@/features/compliance/verifications/components/VerificationQueuePage";

export const Route = createFileRoute("/_authenticated/compliance/")({
  validateSearch: (search: Record<string, unknown>): { status?: string } => ({
    status: typeof search.status === "string" ? search.status : undefined,
  }),
  component: VerificationQueuePage,
});
