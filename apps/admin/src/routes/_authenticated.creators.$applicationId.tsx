import { createFileRoute, useParams } from "@tanstack/react-router";

import { MuseApplicationDetailPage } from "@/features/creators/components/MuseApplicationDetailPage";

const MuseApplicationDetailRoute = () => {
  const { applicationId } = useParams({ from: "/_authenticated/creators/$applicationId" });
  return <MuseApplicationDetailPage applicationId={applicationId} />;
};

export const Route = createFileRoute("/_authenticated/creators/$applicationId")({
  component: MuseApplicationDetailRoute,
});
