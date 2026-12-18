import { useApiMutation } from "@outfiqe/hooks";

import type { ApiClientError } from "@/lib/apiClient";

import { COVERAGE_GAPS_QUERY_KEY } from "../../delivery-coverage/constants/coverage.constants";
import { partnersApi } from "../api/partnersApi";
import type { DeliveryPartner, PartnerCoverageBody } from "../api/partnersSchemas";
import { DELIVERY_PARTNERS_QUERY_KEY } from "../constants/partnerQueryKeys";

export const useReplacePartnerCoverage = (partnerId: string, onSaved: () => void) =>
  useApiMutation<DeliveryPartner, ApiClientError, PartnerCoverageBody>({
    successMessage: "Delivery coverage saved.",
    mutationFn: (body) => partnersApi.replaceCoverage(partnerId, body),
    invalidateKeys: [DELIVERY_PARTNERS_QUERY_KEY, COVERAGE_GAPS_QUERY_KEY],
    onSuccess: onSaved,
  });
