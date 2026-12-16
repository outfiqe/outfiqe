import { Button, Modal, Skeleton } from "@outfiqe/design-system";
import { formatDateTime } from "@outfiqe/utils";
import { useQuery } from "@tanstack/react-query";

import { LoadError } from "../../components/LoadError";
import { agreementsApi } from "../api/agreementsApi";
import type { PolicyVersionSummary } from "../api/agreementsSchemas";
import { versionDetailKey } from "../constants/agreement.constants";
import { PolicyPreview } from "./PolicyPreview";

type VersionViewModalProps = {
  version: PolicyVersionSummary;
  onClose: () => void;
};

export const VersionViewModal = ({ version, onClose }: VersionViewModalProps) => {
  const { id, versionNumber, title, effectiveAt, changeSummary, status } = version;
  const statusText =
    status === "DRAFT"
      ? "Draft. Not published yet."
      : `Published. Takes effect ${formatDateTime(effectiveAt)}. It can't be changed.`;
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: versionDetailKey(id),
    queryFn: () => agreementsApi.getVersion(id),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Version ${versionNumber}: ${title}`}
      description={statusText}
      className="sm:max-w-2xl"
      footer={
        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {changeSummary && (
          <p className="text-sm text-muted-foreground">What changed: {changeSummary}</p>
        )}
        {isLoading && <Skeleton className="h-40 w-full" />}
        {isError && (
          <LoadError message="Couldn't load this version." onRetry={() => void refetch()} />
        )}
        {data && <PolicyPreview body={data.body} />}
      </div>
    </Modal>
  );
};
