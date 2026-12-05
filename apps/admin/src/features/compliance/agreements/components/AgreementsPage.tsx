import {
  Badge,
  Button,
  Select,
  Skeleton,
  Table,
  type TableColumn,
  toast,
} from "@outfiqe/design-system";
import { useInfiniteCursorPage } from "@outfiqe/hooks";
import type { PolicyDocumentType } from "@outfiqe/types";
import { formatDateTime } from "@outfiqe/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { CompliancePageHeader } from "../../components/CompliancePageHeader";
import { LoadError } from "../../components/LoadError";
import { LoadMoreButton } from "../../components/LoadMoreButton";
import { EMPTY_VALUE_TEXT, LOADING_ROW_COUNT } from "../../constants/compliance.constants";
import {
  POLICY_ACCEPTANCE_NOTES,
  POLICY_DOCUMENT_LABELS,
  POLICY_DOCUMENT_TYPE_VALUES,
} from "../../constants/policyDocuments";
import { agreementsApi } from "../api/agreementsApi";
import type {
  PolicyDraftFormValues,
  PolicyVersion,
  PolicyVersionSummary,
} from "../api/agreementsSchemas";
import { versionDetailKey, versionListKey } from "../constants/agreement.constants";
import { PolicyDraftEditor } from "./PolicyDraftEditor";
import { VersionViewModal } from "./VersionViewModal";

const DOCUMENT_FILTER = oneOfFilter<PolicyDocumentType>(
  POLICY_DOCUMENT_TYPE_VALUES,
  "TERMS_OF_SERVICE",
);

const EMPTY_DRAFT: PolicyDraftFormValues = {
  title: "",
  body: "",
  changeSummary: "",
  requiresReacceptance: false,
};

const toDraftValues = ({
  title,
  body,
  changeSummary,
  requiresReacceptance,
}: PolicyVersion): PolicyDraftFormValues => ({
  title,
  body,
  changeSummary: changeSummary ?? "",
  requiresReacceptance,
});

const DocumentVersions = ({ documentType }: { documentType: PolicyDocumentType }) => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.COMPLIANCE);
  const queryClient = useQueryClient();
  const [viewedVersion, setViewedVersion] = useState<PolicyVersionSummary | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [newDraftValues, setNewDraftValues] = useState(EMPTY_DRAFT);

  const { data, isLoading, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteCursorPage(versionListKey(documentType), (cursor) =>
      agreementsApi.listVersions(documentType, cursor),
    );
  const versions = data?.pages.flatMap((page) => page.versions) ?? [];
  const draftSummary = versions.find(({ status }) => status === "DRAFT");
  const latestPublished = versions.find(({ status }) => status === "PUBLISHED");

  const draftQuery = useQuery({
    queryKey: versionDetailKey(draftSummary?.id ?? ""),
    queryFn: () => agreementsApi.getVersion(draftSummary?.id ?? ""),
    enabled: canManage && Boolean(draftSummary),
  });

  const startNewDraft = useMutation({
    mutationFn: async () => {
      if (!latestPublished) return EMPTY_DRAFT;
      const publishedVersion = await queryClient.fetchQuery({
        queryKey: versionDetailKey(latestPublished.id),
        queryFn: () => agreementsApi.getVersion(latestPublished.id),
      });
      return { ...toDraftValues(publishedVersion), changeSummary: "" };
    },
    onSuccess: (startingValues) => {
      setNewDraftValues(startingValues);
      setIsEditorOpen(true);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const columns: TableColumn<PolicyVersionSummary>[] = [
    { key: "version", header: "Version", render: ({ versionNumber }) => versionNumber },
    { key: "title", header: "Title", render: ({ title }) => title },
    {
      key: "status",
      header: "Status",
      render: ({ status }) => (
        <Badge tone={status === "PUBLISHED" ? "positive" : "neutral"} showDot={false}>
          {status === "PUBLISHED" ? "Published" : "Draft"}
        </Badge>
      ),
    },
    {
      key: "effective",
      header: "Takes effect",
      render: ({ effectiveAt }) => (effectiveAt ? formatDateTime(effectiveAt) : EMPTY_VALUE_TEXT),
    },
    {
      key: "view",
      header: "",
      align: "right",
      render: (version) => (
        <Button
          variant="outline"
          size="sm"
          aria-label={`View version ${version.versionNumber}`}
          onClick={() => setViewedVersion(version)}
        >
          View
        </Button>
      ),
    },
  ];

  const draft = draftSummary ? draftQuery.data : null;
  const isEditorShown = canManage && isEditorOpen && draft !== undefined;
  const canOfferEditor = canManage && !isEditorOpen && !isLoading && !isError;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{POLICY_ACCEPTANCE_NOTES[documentType]}</p>

      {canOfferEditor &&
        (draftSummary ? (
          <Button onClick={() => setIsEditorOpen(true)}>Edit draft</Button>
        ) : (
          <Button onClick={() => startNewDraft.mutate()} isLoading={startNewDraft.isPending}>
            New draft
          </Button>
        ))}

      {isEditorOpen && draftQuery.isLoading && <Skeleton className="h-64 w-full" />}
      {isEditorOpen && draftQuery.isError && (
        <LoadError message="Couldn't load the draft." onRetry={() => void draftQuery.refetch()} />
      )}
      {isEditorShown && (
        <PolicyDraftEditor
          key={draft?.id ?? "new"}
          documentType={documentType}
          draft={draft}
          startingValues={draft ? toDraftValues(draft) : newDraftValues}
          onClose={() => setIsEditorOpen(false)}
        />
      )}

      {isError ? (
        <LoadError message="Couldn't load the versions." onRetry={() => void refetch()} />
      ) : (
        <Table
          caption={`${POLICY_DOCUMENT_LABELS[documentType]} versions`}
          columns={columns}
          rows={versions}
          rowKey={({ id }) => id}
          isLoading={isLoading}
          loadingRowCount={LOADING_ROW_COUNT}
          emptyState="No versions yet."
        />
      )}

      <LoadMoreButton
        hasNextPage={Boolean(hasNextPage)}
        isFetchingNextPage={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
      />

      {viewedVersion && (
        <VersionViewModal version={viewedVersion} onClose={() => setViewedVersion(null)} />
      )}
    </div>
  );
};

export const AgreementsPage = () => {
  const [documentType, setDocumentType] = useSearchFilter("document", DOCUMENT_FILTER);

  return (
    <div className="space-y-5">
      <CompliancePageHeader title="Agreements">
        The documents shoppers, muses and brands read and accept.
      </CompliancePageHeader>

      <Select
        aria-label="Document"
        value={documentType}
        onChange={(event) => setDocumentType(DOCUMENT_FILTER.parse(event.target.value))}
        className="w-64"
      >
        {POLICY_DOCUMENT_TYPE_VALUES.map((value) => (
          <option key={value} value={value}>
            {POLICY_DOCUMENT_LABELS[value]}
          </option>
        ))}
      </Select>

      <DocumentVersions key={documentType} documentType={documentType} />
    </div>
  );
};
