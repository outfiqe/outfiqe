import { Badge, Select, Table, type TableColumn } from "@outfiqe/design-system";
import { useInfiniteCursorPage } from "@outfiqe/hooks";
import { formatDate } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";

import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { CompliancePageHeader } from "../../components/CompliancePageHeader";
import { LoadError } from "../../components/LoadError";
import { LoadMoreButton } from "../../components/LoadMoreButton";
import { EMPTY_VALUE_TEXT, LOADING_ROW_COUNT } from "../../constants/compliance.constants";
import { verificationsApi } from "../api/verificationsApi";
import { NOT_SUBMITTED_STATUS, type VerificationListItem } from "../api/verificationsSchemas";
import {
  ALL_STATUSES_FILTER,
  STATUS_FILTER_VALUES,
  VERIFICATION_STATUS_LABELS,
  VERIFICATION_STATUS_TONES,
  VERIFICATIONS_KEY,
} from "../constants/verification.constants";

const DEFAULT_STATUS_FILTER = "SUBMITTED";
const STATUS_FILTER = oneOfFilter(STATUS_FILTER_VALUES, DEFAULT_STATUS_FILTER);

const COLUMNS: TableColumn<VerificationListItem>[] = [
  {
    key: "brand",
    header: "Brand",
    render: ({ brandId, brandName }) => (
      <Link
        to="/compliance/brands/$brandId"
        params={{ brandId }}
        className="font-medium text-foreground underline underline-offset-2"
      >
        {brandName}
      </Link>
    ),
  },
  {
    key: "legalName",
    header: "Legal name",
    render: ({ legalName }) => legalName ?? EMPTY_VALUE_TEXT,
  },
  {
    key: "status",
    header: "Status",
    render: ({ verificationStatus }) => {
      const status = verificationStatus ?? NOT_SUBMITTED_STATUS;
      return (
        <Badge tone={VERIFICATION_STATUS_TONES[status]} showDot={false}>
          {VERIFICATION_STATUS_LABELS[status]}
        </Badge>
      );
    },
  },
  {
    key: "selling",
    header: "Selling",
    render: ({ isSellingHeld }) =>
      isSellingHeld ? (
        <Badge tone="negative" showDot={false}>
          On hold
        </Badge>
      ) : (
        EMPTY_VALUE_TEXT
      ),
  },
  { key: "submitted", header: "Submitted", render: ({ submittedAt }) => formatDate(submittedAt) },
];

export const VerificationQueuePage = () => {
  const [statusFilter, setStatusFilter] = useSearchFilter("status", STATUS_FILTER);
  const requestedStatus = statusFilter === ALL_STATUSES_FILTER ? undefined : statusFilter;

  const { data, isLoading, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteCursorPage([...VERIFICATIONS_KEY, statusFilter], (cursor) =>
      verificationsApi.list(requestedStatus, cursor),
    );
  const brands = data?.pages.flatMap((page) => page.brands) ?? [];

  return (
    <div className="space-y-5">
      <CompliancePageHeader title="Brand verification">
        Business details brands have sent for review.
      </CompliancePageHeader>

      <Select
        aria-label="Filter by verification status"
        value={statusFilter}
        onChange={(event) => setStatusFilter(STATUS_FILTER.parse(event.target.value))}
        className="w-52"
      >
        {STATUS_FILTER_VALUES.map((value) => (
          <option key={value} value={value}>
            {value === ALL_STATUSES_FILTER ? "All brands" : VERIFICATION_STATUS_LABELS[value]}
          </option>
        ))}
      </Select>

      {isError ? (
        <LoadError message="Couldn't load brand verifications." onRetry={() => void refetch()} />
      ) : (
        <Table
          caption="Brand verifications"
          columns={COLUMNS}
          rows={brands}
          rowKey={({ brandId }) => brandId}
          isLoading={isLoading}
          loadingRowCount={LOADING_ROW_COUNT}
          emptyState="No brands match this filter."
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
