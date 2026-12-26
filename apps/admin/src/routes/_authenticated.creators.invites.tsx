import { createFileRoute } from "@tanstack/react-router";

import { MuseInvitesPage } from "@/features/creators/components/MuseInvitesPage";

export const Route = createFileRoute("/_authenticated/creators/invites")({
  validateSearch: (search: Record<string, unknown>): { status?: string } => ({
    status: typeof search.status === "string" ? search.status : undefined,
  }),
  component: MuseInvitesPage,
});
