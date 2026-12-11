import { Input, Label, Select, Table, type TableColumn } from "@outfiqe/design-system";
import { useDebouncedValue, useInfiniteCursorPage } from "@outfiqe/hooks";
import type { PolicyAcceptanceSource, PolicyDocumentType } from "@outfiqe/types";
import { formatDateTime } from "@outfiqe/utils";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { BrandSearchField, type SelectedBrand } from "@/components/BrandSearchField";

import { agreementsApi } from "../../agreements/api/agreementsApi";
import { versionListKey } from "../../agreements/constants/agreement.constants";
import { CompliancePageHeader } from "../../components/CompliancePageHeader";
import { LoadError } from "../../components/LoadError";
import { LoadMoreButton } from "../../components/LoadMoreButton";
import {
  COMPLIANCE_QUERY_ROOT,
  EMPTY_VALUE_TEXT,
  LOADING_ROW_COUNT,
} from "../../constants/compliance.constants";
import {
  POLICY_DOCUMENT_LABELS,
  POLICY_DOCUMENT_TYPE_VALUES,
} from "../../constants/policyDocuments";
import { type AcceptanceRecord, acceptancesApi } from "../api/acceptancesApi";
import { AcceptanceCounts } from "./AcceptanceCounts";

const SEARCH_DEBOUNCE_MS = 300;
const NO_FILTER = "";

const SOURCE_LABELS: Record<PolicyAcceptanceSource, string> = {
  REGISTRATION: "Sign-up",
  SOCIAL_SIGN_IN: "Social sign-in",
  INVITE: "Invite",
  PROMPT: "Prompt",
  SETTINGS: "Settings",
  BRAND_APPLICATION: "Brand application",
};

const COLUMNS: TableColumn<AcceptanceRecord>[] = [
  {
    key: "person",
    header: "Person",
    render: ({ userName, userEmail }) => (
      <>
        <span className="block text-foreground">{userName}</span>
        <span className="block text-xs text-muted-foreground">{userEmail}</span>
      </>
    ),
  },
  {
    key: "document",
    header: "Document",
    render: ({ documentType, versionNumber }) =>
      `${POLICY_DOCUMENT_LABELS[documentType]}, version ${versionNumber}`,
  },
  {
    key: "brand",
    header: "Brand",
    render: ({ brandName, signatoryName, signatoryRole }) =>
      brandName ? (
        <>
          <span className="block text-foreground">{brandName}</span>
          <span className="block text-xs text-muted-foreground">
            {[signatoryName, signatoryRole].filter(Boolean).join(", ")}
          </span>
        </>
      ) : (
        EMPTY_VALUE_TEXT
      ),
  },
  { key: "source", header: "Where", render: ({ source }) => SOURCE_LABELS[source] },
  { key: "ip", header: "IP address", render: ({ ipAddress }) => ipAddress ?? EMPTY_VALUE_TEXT },
  { key: "accepted", header: "Accepted", render: ({ acceptedAt }) => formatDateTime(acceptedAt) },
];

const isDocumentType = (value: string): value is PolicyDocumentType =>
  POLICY_DOCUMENT_TYPE_VALUES.some((documentType) => documentType === value);

type VersionFilterProps = {
  documentType: PolicyDocumentType;
  versionId: string;
  onChange: (versionId: string) => void;
};

const VersionFilter = ({ documentType, versionId, onChange }: VersionFilterProps) => {
  const { data } = useQuery({
    queryKey: [...versionListKey(documentType), "filter-options"],
    queryFn: () => agreementsApi.listVersions(documentType),
  });
  const publishedVersions = data?.versions.filter(({ status }) => status === "PUBLISHED") ?? [];

  return (
    <Select
      aria-label="Filter by version"
      value={versionId}
      onChange={(event) => onChange(event.target.value)}
      className="w-40"
    >
      <option value={NO_FILTER}>All versions</option>
      {publishedVersions.map(({ id, versionNumber }) => (
        <option key={id} value={id}>
          Version {versionNumber}
        </option>
      ))}
    </Select>
  );
};

export const AcceptanceRecordsPage = () => {
  const [documentType, setDocumentType] = useState<PolicyDocumentType | undefined>();
  const [versionId, setVersionId] = useState(NO_FILTER);
  const [emailSearch, setEmailSearch] = useState("");
  const [brand, setBrand] = useState<SelectedBrand | null>(null);
  const userEmail = useDebouncedValue(emailSearch.trim(), SEARCH_DEBOUNCE_MS);

  const filters = {
    documentType,
    versionId: versionId || undefined,
    userEmail: userEmail || undefined,
    brandId: brand?.id,
  };
  const { data, isLoading, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteCursorPage([COMPLIANCE_QUERY_ROOT, "acceptances", filters], (cursor) =>
      acceptancesApi.list(filters, cursor),
    );
  const acceptances = data?.pages.flatMap((page) => page.acceptances) ?? [];

  const changeDocumentType = (value: string) => {
    setDocumentType(isDocumentType(value) ? value : undefined);
    setVersionId(NO_FILTER);
  };

  return (
    <div className="space-y-5">
      <CompliancePageHeader title="Acceptance records">
        Who accepted which version of a document, and when.
      </CompliancePageHeader>

      <AcceptanceCounts />

      <div className="flex flex-wrap items-end gap-3">
        <Select
          aria-label="Filter by document"
          value={documentType ?? NO_FILTER}
          onChange={(event) => changeDocumentType(event.target.value)}
          className="w-56"
        >
          <option value={NO_FILTER}>All documents</option>
          {POLICY_DOCUMENT_TYPE_VALUES.map((value) => (
            <option key={value} value={value}>
              {POLICY_DOCUMENT_LABELS[value]}
            </option>
          ))}
        </Select>
        {documentType && (
          <VersionFilter
            documentType={documentType}
            versionId={versionId}
            onChange={setVersionId}
          />
        )}
        <div className="space-y-1.5">
          <Label htmlFor="acceptance-email-search">Email</Label>
          <Input
            id="acceptance-email-search"
            type="search"
            value={emailSearch}
            onChange={(event) => setEmailSearch(event.target.value)}
            className="w-56"
          />
        </div>
        <div className="w-56">
          <BrandSearchField
            id="acceptance-brand-search"
            label="Brand"
            placeholder="Search brands"
            value={brand}
            onChange={setBrand}
          />
        </div>
      </div>

      {isError ? (
        <LoadError message="Couldn't load the acceptance records." onRetry={() => void refetch()} />
      ) : (
        <Table
          caption="Acceptance records"
          columns={COLUMNS}
          rows={acceptances}
          rowKey={({ id }) => id}
          isLoading={isLoading}
          loadingRowCount={LOADING_ROW_COUNT}
          emptyState="No acceptances match these filters."
        />
      )}

      <LoadMoreButton
        hasNextPage={Boolean(hasNextPage)}
        isFetchingNextPage={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
      />
    </div>
  );
};
