import { useApiMutation } from "@outfiqe/hooks";
import { useQueryClient } from "@tanstack/react-query";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";

import { brandOrdersApi } from "../api/brandOrdersApi";
import type { AdvanceShipmentInput, ReportUnavailableItemsInput } from "../api/brandOrdersSchemas";
import { brandShipmentQueryKey } from "./useBrandShipment";
import { BRAND_SHIPMENTS_QUERY_KEY } from "./useBrandShipments";

export const useShipmentActions = (groupId: string) => {
  const queryClient = useQueryClient();
  const refreshedKeys = [BRAND_SHIPMENTS_QUERY_KEY, brandShipmentQueryKey(groupId)];

  const advance = useApiMutation({
    mutationFn: (input: AdvanceShipmentInput) => brandOrdersApi.advance(groupId, input),
    invalidateKeys: refreshedKeys,
    successMessage: "Shipment updated",
  });
  const markReadyForPickup = useApiMutation({
    mutationFn: () => brandOrdersApi.markReadyForPickup(groupId),
    invalidateKeys: refreshedKeys,
    successMessage: "Marked ready for pickup",
  });
  const requestCancellation = useApiMutation({
    mutationFn: (reason: string) => brandOrdersApi.requestCancellation(groupId, reason),
    invalidateKeys: refreshedKeys,
    successMessage: "Cancellation requested. Our team will review it.",
  });
  const reportUnavailable = useApiMutation({
    mutationFn: (input: ReportUnavailableItemsInput) =>
      brandOrdersApi.reportUnavailable(groupId, input),
    invalidateKeys: refreshedKeys,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["brand-unavailable", groupId] }),
    successMessage: "Sent to Outfiqe. We'll refund the buyer once it's approved.",
  });

  const failedAction = [advance, markReadyForPickup, reportUnavailable, requestCancellation].find(
    ({ isError }) => isError,
  );

  return {
    advance,
    markReadyForPickup,
    reportUnavailable,
    requestCancellation,
    actionErrorMessage: failedAction ? getBrandActionErrorMessage(failedAction.error) : null,
  };
};
