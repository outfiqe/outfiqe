import { RecordList, RecordToolbar } from "@outfiqe/components";
import { Avatar, FormBanner, Table, type TableColumn } from "@outfiqe/design-system";
import { formatRupees } from "@outfiqe/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";

import { TableSkeleton } from "@/components/TableSkeleton";
import { getErrorMessage } from "@/lib/errorMessages";

import { CrmPageHeader } from "../../components/CrmPageHeader";
import { CrmPagination } from "../../components/CrmPagination";
import { CrmTermHint } from "../../components/CrmTermHint";
import { CRM_PAGE_TEXT, PARTNER_TABLE_HEADERS } from "../../constants/crmPageContent";
import { CRM_TERMS } from "../../constants/crmTerms";
import { useCrmListFilters } from "../../hooks/useCrmListFilters";
import { formatDate } from "../../utils/format.utils";
import { crmRelationshipsApi } from "../api/relationshipsApi";
import type { PartnerSummary } from "../api/relationshipsSchemas";

const PAGE_SIZE = 25;
const PARTNER_NOUN = { singular: "partner", plural: "partners" };

const PARTNER_COLUMNS: TableColumn<PartnerSummary>[] = [
  {
    key: "muse",
    header: "Muse",
    render: ({ creatorId, name, handle, avatarUrl }) => (
      <span className="flex items-center gap-3">
        <Avatar name={name} imageUrl={avatarUrl} size="sm" />
        <span className="min-w-0">
          <Link
            to="/crm/partners/$creatorId"
            params={{ creatorId }}
            className="block font-semibold text-primary-strong underline"
          >
            {name}
          </Link>
          <span className="block text-xs text-muted-foreground">@{handle}</span>
        </span>
      </span>
    ),
  },
  {
    key: "clicks",
    header: <CrmTermHint term="Tag clicks" tip={CRM_TERMS.tagClicks} />,
    render: ({ tagClickCount }) => tagClickCount.toLocaleString(),
  },
  {
    key: "orders",
    header: <CrmTermHint term="Orders they brought" tip={CRM_TERMS.ordersBrought} />,
    render: ({ attributedOrderCount }) => attributedOrderCount.toLocaleString(),
  },
  {
    key: "sales",
    header: "Sales they brought",
    render: ({ attributedRevenue }) => formatRupees(attributedRevenue),
  },
  {
    key: "activity",
    header: "Last activity",
    render: ({ lastActivityAt }) => formatDate(lastActivityAt),
  },
];

export const PartnersPage = () => {
  const navigate = useNavigate();
  const { searchText, changeSearchText, search, page, goToPage } = useCrmListFilters();

  const {
    data: partnerPage,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["crm-partners", search, page],
    queryFn: () => crmRelationshipsApi.listPartners({ q: search, page, pageSize: PAGE_SIZE }),
  });

  return (
    <div>
      <CrmPageHeader {...CRM_PAGE_TEXT.partners} />

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: changeSearchText,
          label: "Search muses",
          placeholder: "Search muses",
        }}
      />

      {partnerPage?.reason === "ORGANIZATION_NOT_LINKED_TO_BRAND" ? (
        <FormBanner tone="neutral">
          This organization isn&apos;t linked to a brand yet, so it has no partners.
        </FormBanner>
      ) : (
        <>
          <RecordList
            label="Partners"
            noun={PARTNER_NOUN}
            records={
              partnerPage?.items.map((summary) => ({ ...summary, id: summary.creatorId })) ?? []
            }
            totalCount={partnerPage?.total}
            isLoading={isLoading}
            loadingPlaceholder={<TableSkeleton headers={PARTNER_TABLE_HEADERS} />}
            errorMessage={error ? getErrorMessage(error) : null}
            onRetry={() => void refetch()}
            emptyMessage={
              search
                ? "No partners match your search. Try a shorter name."
                : "No partners yet. Muses appear here once they link or tag your products, or bring in an order."
            }
            renderRecords={(partners) => (
              <Table
                caption="Partners"
                columns={PARTNER_COLUMNS}
                rows={partners}
                rowKey={({ creatorId }) => creatorId}
                onRowClick={({ creatorId }) =>
                  void navigate({ to: "/crm/partners/$creatorId", params: { creatorId } })
                }
              />
            )}
          />
          {partnerPage && partnerPage.items.length > 0 && (
            <CrmPagination page={page} hasMore={partnerPage.hasMore} onPageChange={goToPage} />
          )}
        </>
      )}
    </div>
  );
};
