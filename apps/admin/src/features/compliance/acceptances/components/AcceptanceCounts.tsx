import { StatCard, StatCardSkeleton } from "@outfiqe/design-system";
import { useQuery } from "@tanstack/react-query";

import { LoadError } from "../../components/LoadError";
import { COMPLIANCE_QUERY_ROOT } from "../../constants/compliance.constants";
import { POLICY_DOCUMENT_LABELS } from "../../constants/policyDocuments";
import { acceptancesApi } from "../api/acceptancesApi";

const COUNT_GRID_CLASS = "grid gap-3 sm:grid-cols-2 lg:grid-cols-4";
const SKELETON_CARD_KEYS = ["terms", "privacy", "seller", "creator"];

export const AcceptanceCounts = () => {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [COMPLIANCE_QUERY_ROOT, "acceptance-counts"],
    queryFn: acceptancesApi.counts,
  });

  if (isLoading) {
    return (
      <div className={COUNT_GRID_CLASS}>
        {SKELETON_CARD_KEYS.map((cardKey) => (
          <StatCardSkeleton key={cardKey} />
        ))}
      </div>
    );
  }

  if (isError || !data) {
    return (
      <LoadError message="Couldn't load the acceptance counts." onRetry={() => void refetch()} />
    );
  }

  if (data.length === 0) {
    return <p className="text-sm text-muted-foreground">No document is waiting to be accepted.</p>;
  }

  return (
    <div className={COUNT_GRID_CLASS}>
      {data.map(({ documentType, versionId, versionNumber, acceptedCount, pendingCount }) => (
        <StatCard
          key={versionId}
          label={`${POLICY_DOCUMENT_LABELS[documentType]}, version ${versionNumber}`}
          value={`${acceptedCount} accepted · ${pendingCount} pending`}
        />
      ))}
    </div>
  );
};
