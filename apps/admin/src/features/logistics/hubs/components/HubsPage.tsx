import { RecordList } from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { useHubs } from "../hooks/useHubs";
import { HubCard } from "./HubCard";
import { HubFormModal } from "./HubFormModal";

const HUB_NOUN = { singular: "hub", plural: "hubs" };

export const HubsPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManageHubs = canUse(PLATFORM_MANAGE_PERMISSION.LOGISTICS);
  const { data: hubs, isPending, isError, refetch } = useHubs();
  const [isAddOpen, setIsAddOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Hubs</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Outfiqe&apos;s warehouses: their hours, pickup rounds and the areas riders collect from.
          </p>
        </div>
        {canManageHubs && (
          <Button type="button" onClick={() => setIsAddOpen(true)}>
            Add hub
          </Button>
        )}
      </div>

      <RecordList
        label="Hubs"
        noun={HUB_NOUN}
        records={hubs ?? []}
        isLoading={isPending}
        errorMessage={isError ? "We couldn't load the hubs." : null}
        onRetry={() => void refetch()}
        emptyMessage="No hubs yet."
        renderRecord={(hub) => <HubCard hub={hub} canManage={canManageHubs} />}
      />

      {isAddOpen && <HubFormModal onClose={() => setIsAddOpen(false)} />}
    </div>
  );
};
