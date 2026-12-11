import { createFileRoute } from "@tanstack/react-router";

import { AccountClosuresPage } from "@/features/compliance/account-closures/components/AccountClosuresPage";

export const Route = createFileRoute("/_authenticated/compliance/account-closures")({
  validateSearch: (search: Record<string, unknown>): { status?: string } => ({
    status: typeof search.status === "string" ? search.status : undefined,
  }),
  component: AccountClosuresPage,
});
