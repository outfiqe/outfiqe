import { createFileRoute } from "@tanstack/react-router";

import { AgreementsPage } from "@/features/compliance/agreements/components/AgreementsPage";

export const Route = createFileRoute("/_authenticated/compliance/agreements")({
  validateSearch: (search: Record<string, unknown>): { document?: string } => ({
    document: typeof search.document === "string" ? search.document : undefined,
  }),
  component: AgreementsPage,
});
