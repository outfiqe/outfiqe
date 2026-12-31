import { RecordList } from "@outfiqe/components";
import { Table, type TableColumn } from "@outfiqe/design-system";
import { formatRupees } from "@outfiqe/utils";
import { useState } from "react";

import type { CodRemittanceSummary } from "../api/codSchemas";
import { useInfiniteCodRemittances } from "../hooks/useInfiniteCodRemittances";
import { formatCashDate } from "../utils/codRemittance.utils";
import { CodRemittanceDetailModal } from "./CodRemittanceDetailModal";

const PAYMENT_NOUN = { singular: "payment", plural: "payments" };

type CodRemittancesSectionProps = { partnerId: string };

export const CodRemittancesSection = ({ partnerId }: CodRemittancesSectionProps) => {
  const remittancesQuery = useInfiniteCodRemittances(partnerId);
  const remittances = remittancesQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const [openRemittanceId, setOpenRemittanceId] = useState<string | null>(null);

  const remittanceColumns: TableColumn<CodRemittanceSummary>[] = [
    {
      key: "reference",
      header: "Reference",
      render: ({ id, reference }) => (
        <button
          type="button"
          onClick={() => setOpenRemittanceId(id)}
          className="cursor-pointer font-medium text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {reference}
        </button>
      ),
    },
    {
      key: "received-at",
      header: "Arrived",
      render: ({ receivedAt }) => formatCashDate(receivedAt),
    },
    { key: "parcels", header: "Parcels", render: ({ parcelCount }) => parcelCount },
    {
      key: "received",
      header: "Received",
      align: "right",
      render: ({ receivedAmount }) => formatRupees(receivedAmount),
    },
  ];

  return (
    <section className="space-y-3" aria-labelledby="cod-remittances-heading">
      <h2 id="cod-remittances-heading" className="text-lg font-semibold text-foreground">
        Payments received
      </h2>
      <RecordList
        label="Payments received"
        noun={PAYMENT_NOUN}
        records={remittances}
        isLoading={remittancesQuery.isPending}
        errorMessage={remittancesQuery.isError ? "We couldn't load the payments." : null}
        onRetry={() => void remittancesQuery.refetch()}
        emptyMessage="No payments recorded from this partner yet."
        hasMore={remittancesQuery.hasNextPage}
        isLoadingMore={remittancesQuery.isFetchingNextPage}
        onLoadMore={() => void remittancesQuery.fetchNextPage()}
        renderRecords={(payments) => (
          <Table
            caption="Payments this partner has made to Outfiqe"
            columns={remittanceColumns}
            rows={payments}
            rowKey={({ id }) => id}
          />
        )}
      />
      {openRemittanceId && (
        <CodRemittanceDetailModal
          remittanceId={openRemittanceId}
          onClose={() => setOpenRemittanceId(null)}
        />
      )}
    </section>
  );
};
