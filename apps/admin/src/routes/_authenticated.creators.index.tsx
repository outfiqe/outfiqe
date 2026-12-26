import { createFileRoute } from "@tanstack/react-router";

import { CreatorsPage } from "@/features/creators/components/CreatorsPage";

export const Route = createFileRoute("/_authenticated/creators/")({
  validateSearch: (search: Record<string, unknown>): { status?: string; q?: string } => ({
    status: typeof search.status === "string" ? search.status : undefined,
    q: typeof search.q === "string" ? search.q : undefined,
  }),
  component: CreatorsPage,
});
