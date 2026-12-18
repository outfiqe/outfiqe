import { Button, FormBanner, Modal } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useState } from "react";

import { getErrorMessage } from "@/lib/errorMessages";

import { CoverageRulesEditor } from "../../delivery-coverage/components/CoverageRulesEditor";
import {
  COVERAGE_GAPS_QUERY_KEY,
  NO_COVERAGE_GAPS,
} from "../../delivery-coverage/constants/coverage.constants";
import {
  toHubRuleBodies,
  toHubRuleDrafts,
} from "../../delivery-coverage/utils/coverageRules.utils";
import { hubsApi } from "../api/hubsApi";
import type { Hub, HubPickupCoverageResult } from "../api/hubsSchemas";
import { HUBS_QUERY_KEY } from "../constants/hubQueryKeys";

type HubPickupCoverageModalProps = {
  hub: Hub;
  onClose: () => void;
};

const PICKUP_AREAS_SAVED_MESSAGE = "Pickup areas saved.";
const PICKUP_AREAS_SAVED_WITH_GAPS_MESSAGE =
  "Pickup areas saved. Some places now have coverage gaps; see Delivery zones, Coverage gaps.";

const describeSavedCoverage = ({ gaps }: HubPickupCoverageResult): string =>
  gaps.length > NO_COVERAGE_GAPS
    ? PICKUP_AREAS_SAVED_WITH_GAPS_MESSAGE
    : PICKUP_AREAS_SAVED_MESSAGE;

export const HubPickupCoverageModal = ({ hub, onClose }: HubPickupCoverageModalProps) => {
  const [rules, setRules] = useState(() => toHubRuleDrafts(hub.pickupCoverage));

  const savePickupCoverage = useApiMutation({
    mutationFn: () => hubsApi.setPickupCoverage(hub.id, toHubRuleBodies(rules)),
    invalidateKeys: [HUBS_QUERY_KEY, COVERAGE_GAPS_QUERY_KEY],
    successMessage: describeSavedCoverage,
    onSuccess: onClose,
  });

  const title = `Pickup areas for ${hub.name}`;

  return (
    <Modal open onClose={onClose} title={title} ariaLabel={title}>
      <p className="text-sm text-muted-foreground">
        Riders from this hub collect from brands whose pickup address is in these places. Choose a
        province, district, municipality or area, then switch off any place inside it that the hub
        doesn&apos;t cover.
      </p>

      {savePickupCoverage.isError && (
        <FormBanner className="mt-3">{getErrorMessage(savePickupCoverage.error)}</FormBanner>
      )}

      <div className="mt-4">
        <CoverageRulesEditor rules={rules} onChange={setRules} />
      </div>

      <div className="flex justify-end gap-2.5 pt-5">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={savePickupCoverage.isPending}
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={() => savePickupCoverage.mutate()}
          isLoading={savePickupCoverage.isPending}
        >
          Save pickup areas
        </Button>
      </div>
    </Modal>
  );
};
