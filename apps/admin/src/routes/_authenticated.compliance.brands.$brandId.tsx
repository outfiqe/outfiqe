import { createFileRoute } from "@tanstack/react-router";

import { VerificationDetailPage } from "@/features/compliance/verifications/components/VerificationDetailPage";

export const Route = createFileRoute("/_authenticated/compliance/brands/$brandId")({
  component: VerificationDetailPage,
});
