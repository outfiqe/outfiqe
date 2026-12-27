import { RecordList, RecordRow, StatusBadge } from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { useState } from "react";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { useDeliveryPartners } from "../hooks/useDeliveryPartners";
import { PartnerFormModal } from "./PartnerFormModal";

const PARTNER_NOUN = { singular: "delivery partner", plural: "delivery partners" };

export const PartnersPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.LOGISTICS);
  const { data: partners, isPending, isError, refetch } = useDeliveryPartners();
  const [isFormOpen, setIsFormOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Delivery partners</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            The couriers that deliver parcels from the hub, where they deliver and how their status
            names map to ours.
          </p>
        </div>
        {canManage && <Button onClick={() => setIsFormOpen(true)}>Add partner</Button>}
      </div>

      <RecordList
        label="Delivery partners"
        noun={PARTNER_NOUN}
        records={partners ?? []}
        isLoading={isPending}
        errorMessage={isError ? "We couldn't load the delivery partners." : null}
        onRetry={() => void refetch()}
        emptyMessage="No delivery partners yet. Add one before turning on Outfiqe delivery for brands."
        renderRecord={({ id, name, code, isActive, supportsCod, accounts, coverage }) => (
          <RecordRow
            href={`/logistics/partners/${id}`}
            LinkComponent={brandPlatformComponents.LinkComponent}
            title={name}
            details={`${code} · ${accounts.length} hub account(s) · ${coverage.length} delivery place(s)${supportsCod ? " · collects cash" : ""}`}
            trailing={
              <StatusBadge
                label={isActive ? "Active" : "Paused"}
                tone={isActive ? "positive" : "neutral"}
              />
            }
          />
        )}
      />

      {isFormOpen && <PartnerFormModal partner={null} onClose={() => setIsFormOpen(false)} />}
    </div>
  );
};
